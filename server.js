/**
 * YTPull API — All-in-One Media Downloader (YouTube, Instagram, Snapchat)
 * Created by Sahil Pathak
 */

import express from 'express';
import cors from 'cors';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8787;
const DIST = path.join(__dirname, 'dist');

function resolveYtdlp() {
  if (fs.existsSync('/usr/local/bin/yt-dlp')) return '/usr/local/bin/yt-dlp';
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  return 'yt-dlp';
}
const YTDLP = resolveYtdlp();

const HAS_FFMPEG = (() => {
  try {
    execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const CACHE_DIR = process.env.CACHE_DIR || path.join(os.tmpdir(), 'ytpull-cache');

function getCookieArgs() {
  if (process.env.COOKIES_FILE && fs.existsSync(process.env.COOKIES_FILE)) {
    const writableCookies = path.join(os.tmpdir(), 'cookies.txt');
    if (!fs.existsSync(writableCookies)) {
      fs.copyFileSync(process.env.COOKIES_FILE, writableCookies);
    }
    return ['--cookies', writableCookies];
  }
  return [];
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 2;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

fs.mkdirSync(CACHE_DIR, { recursive: true });

const app = express();
app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json({ limit: '16kb' }));

const YT_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'];
const IG_HOSTS = ['instagram.com', 'www.instagram.com', 'm.instagram.com', 'instagr.am'];
const SC_HOSTS = ['snapchat.com', 'www.snapchat.com', 'story.snapchat.com', 't.snapchat.com'];

const infoCache = new Map();
const searchCache = new Map();

function detectMedia(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  if (/^[\w-]{11}$/.test(trimmed)) {
    return {
      platform: 'youtube',
      id: trimmed,
      url: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').toLowerCase();

  if (YT_HOSTS.some(h => h.replace(/^www\./, '') === host)) {
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      if (id && /^[\w-]{11}$/.test(id)) {
        return { platform: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` };
      }
      return null;
    }
    const v = url.searchParams.get('v');
    if (v && /^[\w-]{11}$/.test(v)) {
      return { platform: 'youtube', id: v, url: `https://www.youtube.com/watch?v=${v}` };
    }
    const m = url.pathname.match(/\/(?:shorts|embed|live|v)\/([\w-]{11})/);
    if (m) {
      return { platform: 'youtube', id: m[1], url: `https://www.youtube.com/watch?v=${m[1]}` };
    }
    return null;
  }

  if (IG_HOSTS.some(h => h.replace(/^www\./, '') === host)) {
    const cleanPath = url.pathname.replace(/\/+$/, '');
    if (!cleanPath || cleanPath === '/') return null;
    const cleanUrl = `https://www.instagram.com${cleanPath}/`;
    const id = 'ig_' + crypto.createHash('sha1').update(cleanUrl).digest('hex').slice(0, 12);
    return { platform: 'instagram', id, url: cleanUrl };
  }

  if (SC_HOSTS.some(h => h.replace(/^www\./, '') === host)) {
    const cleanUrl = `${url.origin}${url.pathname}`;
    const id = 'sc_' + crypto.createHash('sha1').update(cleanUrl).digest('hex').slice(0, 12);
    return { platform: 'snapchat', id, url: cleanUrl };
  }

  return null;
}

function spawnYtdlp(args, { timeoutMs = 12000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(YTDLP, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Timed out while fetching media. Please try again.'));
    }, timeoutMs);

    child.stdout.on('data', d => { out += d.toString(); });
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) return resolve(out);
      reject(new Error(err.trim().split('\n').slice(-4).join(' ') || `yt-dlp exited with ${code}`));
    });
  });
}

async function runYtdlp(args, { platform = 'youtube', timeoutMs = 12000 } = {}) {
  if (platform !== 'youtube') {
    return await spawnYtdlp(
      [
        '--no-check-certificates',
        '--socket-timeout', '8',
        '--user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        ...args,
      ],
      { timeoutMs }
    );
  }

  const cookies = getCookieArgs();
  const base = ['--no-check-certificates', '--socket-timeout', '8', '--js-runtimes', 'node'];
  const attempts = [
    [...base, '--extractor-args', 'youtube:player_client=android_vr', ...args],
    ...(cookies.length > 0
      ? [[...base, '--extractor-args', 'youtube:player_client=tv_embedded,mweb', ...cookies, ...args]]
      : [[...base, '--extractor-args', 'youtube:player_client=web_safari', ...args]]),
  ];

  let lastErr;
  for (const cmdArgs of attempts) {
    try {
      return await spawnYtdlp(cmdArgs, { timeoutMs });
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function fetchYoutubeOembed(media) {
  const res = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(media.url)}&format=json`,
    { signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) throw new Error('Video is private or unavailable.');
  const data = await res.json();
  return {
    id: media.id,
    platform: 'youtube',
    title: data.title || `YouTube Video (${media.id})`,
    author: data.author_name || 'YouTube',
    channelUrl: data.author_url || '',
    duration: 0,
    durationLabel: 'HD',
    views: 0,
    likes: 0,
    uploaded: '',
    thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${media.id}/hqdefault.jpg`,
    heights: [1080, 720, 480, 360],
    isLive: false,
  };
}

/* Fallback via Cobalt public instances when Render datacenter IP is blocked by YouTube */
const COBALT_NODES = [
  'https://cobalt-api.kwiatekmiki.com/',
  'https://cobalt.api.timelessnesses.me/',
  'https://api.cobalt.best/',
];

async function fetchViaCobalt(media, { type, height, bitrate }, targetPath) {
  const body = {
    url: media.url,
    downloadMode: type === 'audio' ? 'audio' : 'auto',
    audioFormat: 'mp3',
    audioBitrate: String(bitrate || 128),
    videoQuality: String(height || 720),
    filenameStyle: 'basic',
  };

  for (const nodeUrl of COBALT_NODES) {
    try {
      const res = await fetch(nodeUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && data.url) {
        const fileRes = await fetch(data.url, { signal: AbortSignal.timeout(60000) });
        if (!fileRes.ok || !fileRes.body) continue;
        await pipeline(Readable.fromWeb(fileRes.body), fs.createWriteStream(targetPath));
        if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
          return targetPath;
        }
      }
    } catch {
      /* try next cobalt node */
    }
  }
  throw new Error('Could not fetch media stream from YouTube.');
}

const inflight = new Map();

function buildJob({ type, height, bitrate, platform }) {
  if (type === 'audio') {
    const abr = Math.min(Math.max(parseInt(bitrate, 10) || 128, 64), 320);
    if (!HAS_FFMPEG) {
      return { ext: 'm4a', args: ['-f', 'ba[ext=m4a]/ba/b'] };
    }
    return {
      ext: 'mp3',
      args: [
        '-f', 'ba[ext=m4a]/ba/b[height<=360]/b',
        '-x',
        '--audio-format', 'mp3',
        '--audio-quality', `${abr}k`,
        '--postprocessor-args', 'ffmpeg:-q:a 5 -threads 2',
      ],
    };
  }

  if (platform !== 'youtube') {
    if (!HAS_FFMPEG) {
      return { ext: 'mp4', args: ['-f', 'b[ext=mp4]/b'] };
    }
    return {
      ext: 'mp4',
      args: ['-f', 'b[ext=mp4]/bv*+ba/b', '--merge-output-format', 'mp4'],
    };
  }

  let h = Math.min(Math.max(parseInt(height, 10) || 720, 144), 2160);
  if (!HAS_FFMPEG || h <= 720) {
    return {
      ext: 'mp4',
      args: [
        '-f',
        `b[height<=${h}][ext=mp4]/bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}]/b`,
        '--merge-output-format', 'mp4',
      ],
    };
  }

  return {
    ext: 'mp4',
    args: [
      '-f',
      `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/bv*[height<=${h}]+ba/b[height<=${h}]/b`,
      '--merge-output-format', 'mp4',
    ],
  };
}

async function prepareFile(media, job, key, rawOpts) {
  const target = path.join(CACHE_DIR, `${key}.${job.ext}`);

  if (fs.existsSync(target) && fs.statSync(target).size > 0) return target;
  if (inflight.has(key)) return inflight.get(key);

  const template = path.join(CACHE_DIR, `${key}.%(ext)s`);
  const cookies = getCookieArgs();

  const attempt = (extraArgs) =>
    new Promise((resolve, reject) => {
      const args = [
        '--js-runtimes', 'node',
        ...extraArgs,
        ...job.args,
        '--no-playlist',
        '--no-warnings',
        '--no-check-certificates',
        '--no-part',
        '--concurrent-fragments', '4',
        '--buffer-size', '16K',
        '--retries', '2',
        '--fragment-retries', '2',
        '--socket-timeout', '15',
        '-o', template,
        media.url,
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
            .slice(-4)
            .join(' ');
          return reject(new Error(tail || 'Download failed.'));
        }
        resolve(target);
      });
    });

  const task = (async () => {
    if (media.platform !== 'youtube') {
      return await attempt([
        '--user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ]);
    }

    const plans = [
      ['--extractor-args', 'youtube:player_client=android_vr'],
      ...(cookies.length > 0
        ? [['--extractor-args', 'youtube:player_client=tv_embedded,mweb', ...cookies]]
        : [['--extractor-args', 'youtube:player_client=web_safari']]),
    ];

    let lastErr;
    for (const planArgs of plans) {
      try {
        return await attempt(planArgs);
      } catch (e) {
        lastErr = e;
      }
    }

    // If yt-dlp is blocked on Render IP, fall back to Cobalt stream nodes
    return await fetchViaCobalt(media, rawOpts, target).catch(() => {
      throw lastErr;
    });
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

  const contentType = downloadName.endsWith('.mp3')
    ? 'audio/mpeg'
    : downloadName.endsWith('.m4a')
    ? 'audio/mp4'
    : 'video/mp4';

  res.setHeader('Content-Type', contentType);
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
  const base = (title || 'media')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90) || 'media';
  return `${base}.${ext}`;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ytpull-api',
    by: 'Sahil Pathak',
    supports: ['youtube', 'instagram', 'snapchat'],
    ytdlp: YTDLP,
    ffmpeg: HAS_FFMPEG,
    cookiesLoaded: getCookieArgs().length > 0,
    uptime: process.uptime(),
  });
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    return res.status(400).json({ error: 'Search query is required.' });
  }

  const key = q.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.ts < 1000 * 60 * 30) {
    return res.json(cached.data);
  }

  try {
    const raw = await runYtdlp(
      ['--flat-playlist', '--no-warnings', '-J', `ytsearch8:${q}`],
      { platform: 'youtube' }
    );
    const d = JSON.parse(raw);

    const results = (d.entries || [])
      .filter(e => e && e.id)
      .map(e => ({
        id: e.id,
        url: `https://www.youtube.com/watch?v=${e.id}`,
        title: e.title || 'Untitled',
        author: e.uploader || e.channel || '',
        duration: e.duration || 0,
        durationLabel: formatDuration(e.duration || 0),
        views: e.view_count || 0,
        thumbnail:
          (Array.isArray(e.thumbnails) && e.thumbnails.length > 0
            ? e.thumbnails[e.thumbnails.length - 1].url
            : e.thumbnail) || `https://i.ytimg.com/vi/${e.id}/hqdefault.jpg`,
      }));

    const payload = { query: q, results };
    searchCache.set(key, { ts: Date.now(), data: payload });
    res.json(payload);
  } catch (e) {
    res.status(502).json({ error: cleanError(e.message) });
  }
});

app.get('/api/info', async (req, res) => {
  const media = detectMedia(req.query.url || req.query.videoId);
  if (!media) {
    return res.status(400).json({
      error: 'Paste a valid YouTube, Instagram, or Snapchat link — or type a song name to search.',
    });
  }

  const cached = infoCache.get(media.id);
  if (cached && Date.now() - cached.ts < 1000 * 60 * 30) {
    return res.json(cached.data);
  }

  try {
    const raw = await runYtdlp(
      ['-J', '--no-playlist', '--no-warnings', media.url],
      { platform: media.platform }
    );
    const parsed = JSON.parse(raw);
    const d = Array.isArray(parsed.entries) && parsed.entries.length > 0 ? parsed.entries[0] : parsed;

    const heights = new Set();
    for (const f of d.formats || []) {
      if (f.vcodec && f.vcodec !== 'none' && f.height) heights.add(f.height);
    }

    const defaultHeights =
      media.platform === 'youtube' ? [1080, 720, 480, 360] : [1080, 720];

    const payload = {
      id: d.id || media.id,
      platform: media.platform,
      title: d.title || `${media.platform.toUpperCase()} Video`,
      author: d.uploader || d.channel || d.creator || media.platform.toUpperCase(),
      channelUrl: d.channel_url || d.uploader_url || '',
      duration: d.duration || 0,
      durationLabel: formatDuration(d.duration || 0),
      views: d.view_count || 0,
      likes: d.like_count || 0,
      uploaded: d.upload_date || '',
      thumbnail:
        d.thumbnail ||
        (media.platform === 'youtube' ? `https://i.ytimg.com/vi/${d.id}/maxresdefault.jpg` : ''),
      heights: heights.size > 0 ? [...heights].sort((a, b) => b - a) : defaultHeights,
      isLive: !!d.is_live,
    };

    infoCache.set(media.id, { ts: Date.now(), data: payload });
    res.json(payload);
  } catch (e) {
    if (media.platform === 'youtube') {
      try {
        const fallback = await fetchYoutubeOembed(media);
        infoCache.set(media.id, { ts: Date.now(), data: fallback });
        return res.json(fallback);
      } catch {
        /* fall through to cleanError */
      }
    }
    res.status(502).json({ error: cleanError(e.message, media.platform) });
  }
});

app.get('/api/download', async (req, res) => {
  const media = detectMedia(req.query.url || req.query.videoId);
  if (!media) {
    return res.status(400).json({ error: 'Invalid YouTube, Instagram, or Snapchat link.' });
  }

  const type = req.query.type === 'audio' ? 'audio' : 'video';
  const rawOpts = {
    type,
    height: req.query.height,
    bitrate: req.query.bitrate,
  };
  const job = buildJob({
    ...rawOpts,
    platform: media.platform,
  });

  const key = crypto
    .createHash('sha1')
    .update(`${media.id}|${type}|${req.query.height || ''}|${req.query.bitrate || ''}`)
    .digest('hex')
    .slice(0, 20);

  const cachedTitle = infoCache.get(media.id)?.data?.title;
  const title = req.query.title || cachedTitle || `ytpull-${media.id}`;

  try {
    const file = await prepareFile(media, job, key, rawOpts);
    sendFileWithRange(req, res, file, safeName(title, job.ext));
  } catch (e) {
    console.error('[download error]', e.message);
    if (!res.headersSent) res.status(502).json({ error: cleanError(e.message, media.platform) });
  }
});

function cleanError(msg, platform = 'youtube') {
  const m = String(msg || '').replace(/\x1b\[[0-9;]*m/g, '');
  if (/Private video|unavailable|removed/i.test(m)) {
    return 'This video is private or unavailable.';
  }
  if (platform === 'instagram' && /login|rate-limit|cookies|429/i.test(m)) {
    return 'Instagram temporarily blocked this request or the reel is private. Try a public Reel link.';
  }
  if (platform === 'snapchat' && /404|not found|unavailable/i.test(m)) {
    return 'This Snapchat Spotlight/Story link is private or expired.';
  }
  return m.slice(0, 400) || 'Something went wrong.';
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

function sweepCache() {
  const now = Date.now();
  for (const name of fs.readdirSync(CACHE_DIR)) {
    const p = path.join(CACHE_DIR, name);
    try {
      if (now - fs.statSync(p).mtimeMs > CACHE_TTL_MS) fs.rmSync(p, { force: true });
    } catch {
      /* ignore */
    }
  }
}
sweepCache();
setInterval(sweepCache, 1000 * 60 * 30).unref();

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
  console.log(`  cookies: ${getCookieArgs().length > 0 ? 'loaded' : 'none'}`);
  console.log(`  Created by Sahil Pathak\n`);
});
