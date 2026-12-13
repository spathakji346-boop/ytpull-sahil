/**
 * YTPull API — fast YouTube download backend
 * ------------------------------------------------------------
 * Created by Sahil Pathak
 * GitHub: https://github.com/sahilpathak
 */

import express from 'express';
import cors from 'cors';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8787;
const DIST = path.join(__dirname, 'dist');

/* ---- find yt-dlp: env var -> ./bin -> system PATH ---- */
function resolveYtdlp() {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const local = path.join(__dirname, 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  if (fs.existsSync(local)) return local;
  return 'yt-dlp';
}
const YTDLP = resolveYtdlp();

/* ---- ffmpeg is only needed for merging high resolutions / mp3 ---- */
const HAS_FFMPEG = (() => {
  try {
    execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const CACHE_DIR = process.env.CACHE_DIR || path.join(os.tmpdir(), 'ytpull-cache');
fs.mkdirSync(CACHE_DIR, { recursive: true });

/* Copy cookies.txt to writable /tmp so yt-dlp doesn't fail on Render's read-only /etc/secrets */
function resolveWritableCookies() {
  const src = process.env.COOKIES_FILE || (fs.existsSync('/etc/secrets/cookies.txt') ? '/etc/secrets/cookies.txt' : '');
  if (!src || !fs.existsSync(src)) return [];
  try {
    const dest = path.join(os.tmpdir(), 'ytpull-cookies.txt');
    fs.copyFileSync(src, dest);
    return ['--cookies', dest];
  } catch {
    return ['--cookies', src];
  }
}
const COOKIE_ARGS = resolveWritableCookies();

/* optional proxy */
const PROXY_ARGS =
  process.env.YTDLP_PROXY && process.env.YTDLP_PROXY.trim()
    ? ['--proxy', process.env.YTDLP_PROXY.trim()]
    : [];

const BASE_ARGS = [
  '--no-check-certificates',
  '--force-ipv4',
  '--js-runtimes', `node:${process.execPath}`,
  ...PROXY_ARGS,
  ...COOKIE_ARGS,
];

const CACHE_TTL_MS = 1000 * 60 * 60 * 2;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

const app = express();
app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json({ limit: '16kb' }));

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

const YT_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'];

function parseVideoId(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    if (/^[\w-]{11}$/.test(raw.trim())) return raw.trim();
    return null;
  }
  const host = url.hostname.replace(/^www\./, '');
  if (!YT_HOSTS.some(h => h.replace(/^www\./, '') === host)) return null;

  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }
  const v = url.searchParams.get('v');
  if (v && /^[\w-]{11}$/.test(v)) return v;
  const m = url.pathname.match(/\/(?:shorts|embed|live|v)\/([\w-]{11})/);
  return m ? m[1] : null;
}

function normalisedUrl(raw) {
  const id = parseVideoId(raw);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

function spawnYtdlp(args, { timeoutMs = 45000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(YTDLP, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Timed out while talking to YouTube. Try again.'));
    }, timeoutMs);

    child.stdout.on('data', d => { out += d.toString(); });
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) return resolve(out);
      reject(new Error(err.trim().split('\n').slice(-3).join(' ') || `yt-dlp exited with ${code}`));
    });
  });
}

async function runYtdlp(args, opts = {}) {
  const full = [...BASE_ARGS, ...args];
  try {
    return await spawnYtdlp(
      ['--extractor-args', 'youtube:player_client=tv_embedded,mediaconnect', ...full],
      opts
    );
  } catch (e) {
    if (/Sign in to confirm|not a bot|player response/i.test(e.message)) {
      return spawnYtdlp(
        ['--extractor-args', 'youtube:player_client=android,web_safari', ...full],
        opts
      );
    }
    throw e;
  }
}

const inflight = new Map();

function buildJob({ type, height, bitrate }) {
  if (type === 'audio') {
    const abr = Math.min(Math.max(parseInt(bitrate, 10) || 192, 48), 320);
    if (!HAS_FFMPEG) {
      return { ext: 'm4a', args: ['-f', 'ba[ext=m4a]/ba/b'] };
    }
    return {
      ext: 'mp3',
      args: ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', `${abr}k`],
    };
  }

  let h = Math.min(Math.max(parseInt(height, 10) || 720, 144), 2160);
  if (!HAS_FFMPEG) {
    h = Math.min(h, 720);
    return { ext: 'mp4', args: ['-f', `b[height<=${h}][ext=mp4]/b[height<=${h}]/b`] };
  }

  return {
    ext: 'mp4',
    args: [
      '-f',
      `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/bv*[height<=${h}]+ba/b[height<=${h}][ext=mp4]/b[height<=${h}]/b`,
      '--merge-output-format', 'mp4',
    ],
  };
}

async function prepareFile(url, job, key) {
  const target = path.join(CACHE_DIR, `${key}.${job.ext}`);

  if (fs.existsSync(target) && fs.statSync(target).size > 0) return target;
  if (inflight.has(key)) return inflight.get(key);

  const template = path.join(CACHE_DIR, `${key}.%(ext)s`);

  const attempt = (extra = []) =>
    new Promise((resolve, reject) => {
      const args = [
        ...extra,
        ...job.args,
        ...BASE_ARGS,
        '--no-playlist',
        '--no-warnings',
        '--concurrent-fragments', '4',
        '--retries', '3',
        '--socket-timeout', '20',
        '-o', template,
        url,
      ];

      const child = spawn(YTDLP, args, { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      child.stderr.on('data', d => { err += d.toString(); });

      child.on('error', e => reject(e));
      child.on('close', code => {
        const exists = fs.existsSync(target) && fs.statSync(target).size > 0;
        if (code !== 0 || !exists) {
          const tail = err
            .replace(/\x1b\[[0-9;]*m/g, '')
            .split('\n')
            .map(l => l.trim())
            .filter(l => l && !l.startsWith('[') && !/% of/.test(l))
            .slice(-3)
            .join(' ');
          return reject(new Error(tail || 'Download failed. The video may be private or region locked.'));
        }
        resolve(target);
      });
    });

  const task = (async () => {
    try {
      return await attempt(['--extractor-args', 'youtube:player_client=tv_embedded,mediaconnect']);
    } catch (e) {
      if (/Sign in to confirm|not a bot|player response/i.test(e.message)) {
        try {
          return await attempt(['--extractor-args', 'youtube:player_client=android,web_safari']);
        } catch (e2) {
          throw e2;
        }
      }
      throw e;
    }
  })()
    .catch(err => {
      for (const f of fs.readdirSync(CACHE_DIR)) {
        if (f.startsWith(key + '.')) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
      }
      throw err;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, task);
  return task;
}

function sendFileWithRange(req, res, filePath, downloadName) {
  const stat = fs.statSync(filePath);
  const range = req.headers.range;

  res.setHeader('Content-Type', downloadName.endsWith('.mp3') ? 'audio/mpeg' : 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${downloadName.replace(/[^\w.\- ]+/g, '_')}"`
  );
  res.setHeader('Cache-Control', 'no-store');

  if (!range) {
    res.setHeader('Content-Length', stat.size);
    return fs.createReadStream(filePath).pipe(res);
  }

  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start = m && m[1] ? parseInt(m[1], 10) : 0;
  let end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
  if (Number.isNaN(start) || start < 0) start = 0;
  if (Number.isNaN(end) || end >= stat.size) end = stat.size - 1;
  if (start > end) {
    res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
    return res.end();
  }

  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
  res.setHeader('Content-Length', end - start + 1);
  fs.createReadStream(filePath, { start, end }).pipe(res);
}

function safeName(title, ext) {
  const base = (title || 'video')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90) || 'video';
  return `${base}.${ext}`;
}

/* ------------------------------------------------------------------ */
/* routes                                                             */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ytpull-api',
    by: 'Sahil Pathak',
    cookies: COOKIE_ARGS.length > 0,
    proxy: PROXY_ARGS.length > 0,
    uptime: process.uptime(),
  });
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Enter a song or video name.' });

  try {
    const raw = await spawnYtdlp(
      [...BASE_ARGS, '--flat-playlist', '--dump-single-json', '--no-warnings', `ytsearch8:${q}`],
      { timeoutMs: 30000 }
    );
    const parsed = JSON.parse(raw);
    const results = (parsed.entries || [])
      .filter(e => e && e.id)
      .map(e => ({
        id: e.id,
        title: e.title || 'Untitled',
        author: e.uploader || e.channel || '',
        duration: e.duration || 0,
        durationLabel: formatDuration(e.duration || 0),
        views: e.view_count || 0,
        thumbnail: `https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${e.id}`,
      }));
    res.json({ results });
  } catch (e) {
    res.status(502).json({ error: cleanError(e.message) });
  }
});

app.get('/api/info', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) {
    return res.status(400).json({ error: 'That does not look like a YouTube link. Paste a full video URL.' });
  }

  try {
    const raw = await runYtdlp(['-J', '--no-playlist', '--no-warnings', url]);
    const d = JSON.parse(raw);

    const heights = new Set();
    for (const f of d.formats || []) {
      if (f.vcodec && f.vcodec !== 'none' && f.height) heights.add(f.height);
    }

    res.json({
      id: d.id,
      title: d.title,
      author: d.uploader || d.channel || '',
      channelUrl: d.channel_url || '',
      duration: d.duration || 0,
      durationLabel: formatDuration(d.duration || 0),
      views: d.view_count || 0,
      likes: d.like_count || 0,
      uploaded: d.upload_date || '',
      thumbnail:
        d.thumbnail ||
        `https://i.ytimg.com/vi/${d.id}/maxresdefault.jpg`,
      heights: [...heights].sort((a, b) => b - a),
      isLive: !!d.is_live,
    });
  } catch (e) {
    res.status(502).json({ error: cleanError(e.message) });
  }
});

app.get('/api/download', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) return res.status(400).json({ error: 'Invalid YouTube link.' });

  const type = req.query.type === 'audio' ? 'audio' : 'video';
  const job = buildJob({
    type,
    height: req.query.height,
    bitrate: req.query.bitrate,
  });

  const id = parseVideoId(url);
  const key = crypto
    .createHash('sha1')
    .update(`${id}|${type}|${req.query.height || ''}|${req.query.bitrate || ''}`)
    .digest('hex')
    .slice(0, 20);

  let title = 'video';
  try {
    const raw = await runYtdlp(['--print', '%(title)s', '--no-playlist', '--no-warnings', url], {
      timeoutMs: 20000,
    });
    title = raw.trim().split('\n')[0] || 'video';
  } catch {
    /* cosmetic */
  }

  try {
    const file = await prepareFile(url, job, key);
    sendFileWithRange(req, res, file, safeName(title, job.ext));
  } catch (e) {
    if (!res.headersSent) res.status(502).json({ error: cleanError(e.message) });
  }
});

function cleanError(msg) {
  const m = String(msg || '').replace(/\x1b\[[0-9;]*m/g, '');
  if (/Sign in to confirm|bot/i.test(m)) {
    return 'YouTube asked this server to verify it is not a bot. Add cookies.txt to the server (see README) and retry.';
  }
  if (/Private video|unavailable|removed/i.test(m)) return 'This video is private or unavailable.';
  if (/age/i.test(m)) return 'This video is age-restricted. The server needs a cookies.txt file (see README).';
  return m.slice(0, 300) || 'Something went wrong.';
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${m}:${String(r).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* cache cleaner                                                      */
/* ------------------------------------------------------------------ */

function sweepCache() {
  const now = Date.now();
  for (const name of fs.readdirSync(CACHE_DIR)) {
    const p = path.join(CACHE_DIR, name);
    try {
      if (now - fs.statSync(p).mtimeMs > CACHE_TTL_MS) fs.rmSync(p, { force: true });
    } catch { /* ignore */ }
  }
}
sweepCache();
setInterval(sweepCache, 1000 * 60 * 30).unref();

/* ------------------------------------------------------------------ */
/* the website itself — same server, same port, one URL               */
/* ------------------------------------------------------------------ */

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { maxAge: '1h', index: false }));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('html')
      .send(
        '<pre style="font:14px monospace;padding:24px;background:#08080b;color:#e8e8ee">' +
          'YTPull API is running.\n\nBut the website has not been built yet.\n\n' +
          'Run:\n  npm install\n  npm run build\n  npm start\n\n-Created by Sahil Pathak</pre>'
      );
  });
}

app.listen(PORT, () => {
  console.log(`\n  YTPull running on http://localhost:${PORT}`);
  console.log(`  yt-dlp: ${YTDLP}  |  ffmpeg: ${HAS_FFMPEG ? 'yes' : 'no (max 720p, m4a audio)'}`);
  console.log(`  Created by Sahil Pathak\n`);
});
