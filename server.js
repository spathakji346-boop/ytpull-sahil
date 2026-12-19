/**
 * YTPull API — RapidAPI (YTStream) powered YouTube downloader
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

const RAPIDAPI_KEY = (process.env.RAPIDAPI_KEY || '').trim();
const RAPIDAPI_HOST = (process.env.RAPIDAPI_HOST || 'ytstream-download-youtube-videos.p.rapidapi.com').trim();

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

async function fetchJson(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok) {
      throw new Error(json.message || json.error || `HTTP ${res.status}`);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function ytstreamFetchInfo(id) {
  if (!RAPIDAPI_KEY) {
    throw new Error('RAPIDAPI_KEY is missing in Render Environment Variables.');
  }
  const apiUrl = `https://${RAPIDAPI_HOST}/dl?id=${encodeURIComponent(id)}`;
  const data = await fetchJson(apiUrl, {
    headers: {
      'x-rapidapi-key': RAPIDAPI_KEY,
      'x-rapidapi-host': RAPIDAPI_HOST,
    },
  });
  if (!data || (data.status && data.status !== 'OK')) {
    throw new Error(data?.msg || data?.error || 'YTStream could not fetch this video.');
  }
  return data;
}

async function downloadStreamToFile(streamUrl, outPath) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch(streamUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok || !res.body) throw new Error(`Stream HTTP ${res.status}`);
    const fileStream = fs.createWriteStream(outPath);
    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      fileStream.write(Buffer.from(value));
    }
    await new Promise((resolve, reject) => {
      fileStream.on('finish', resolve);
      fileStream.on('error', reject);
      fileStream.end();
    });
    if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 1024) {
      throw new Error('Downloaded file was empty.');
    }
  } finally {
    clearTimeout(timer);
  }
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || 'ffmpeg', ['-y', ...args], { stdio: 'ignore' });
    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (${code})`))));
  });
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

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${m}:${String(r).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* routes                                                             */
/* ------------------------------------------------------------------ */

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'ytpull-api',
    engine: 'ytstream-rapidapi',
    hasKey: Boolean(RAPIDAPI_KEY),
    host: RAPIDAPI_HOST,
    ffmpeg: HAS_FFMPEG,
    uptime: process.uptime(),
  });
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Enter a song or video name.' });
  if (!RAPIDAPI_KEY) {
    return res.status(500).json({ error: 'RAPIDAPI_KEY is missing in Render Environment.' });
  }

  try {
    const apiUrl = `https://${RAPIDAPI_HOST}/search?query=${encodeURIComponent(q)}`;
    const data = await fetchJson(apiUrl, {
      headers: {
        'x-rapidapi-key': RAPIDAPI_KEY,
        'x-rapidapi-host': RAPIDAPI_HOST,
      },
    });
    const list = (data.data || data.items || [])
      .filter(i => i.type === 'video' || i.videoId)
      .slice(0, 8)
      .map(i => ({
        id: i.videoId,
        title: i.title || 'Untitled',
        author: i.channelTitle || i.author || '',
        duration: 0,
        durationLabel: i.lengthText || '0:00',
        views: Number(i.viewCount) || 0,
        thumbnail: (i.thumbnail && i.thumbnail[0]?.url) || `https://i.ytimg.com/vi/${i.videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${i.videoId}`,
      }));
    return res.json({ results: list });
  } catch (e) {
    return res.status(502).json({ error: `Search failed: ${e.message}` });
  }
});

app.get('/api/info', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) {
    return res.status(400).json({ error: 'That does not look like a YouTube link. Paste a full video URL.' });
  }
  const id = parseVideoId(url);

  try {
    const d = await ytstreamFetchInfo(id);
    const heights = new Set();
    for (const f of [...(d.formats || []), ...(d.adaptiveFormats || [])]) {
      if (f.height) heights.add(Number(f.height));
      else if (f.qualityLabel) {
        const h = parseInt(f.qualityLabel, 10);
        if (h) heights.add(h);
      }
    }
    if (heights.size === 0) [1080, 720, 480, 360].forEach(h => heights.add(h));

    return res.json({
      id: d.id || id,
      title: d.title || 'YouTube Video',
      author: d.channelTitle || '',
      channelUrl: d.channelId ? `https://www.youtube.com/channel/${d.channelId}` : '',
      duration: Number(d.lengthSeconds) || 0,
      durationLabel: formatDuration(d.lengthSeconds),
      views: Number(d.viewCount) || 0,
      likes: 0,
      uploaded: d.publishDate || '',
      thumbnail:
        (d.thumbnail && d.thumbnail[d.thumbnail.length - 1]?.url) ||
        `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
      heights: [...heights].sort((a, b) => b - a),
      isLive: Boolean(d.isLiveContent),
    });
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }
});

const inflight = new Map();

app.get('/api/download', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) return res.status(400).json({ error: 'Invalid YouTube link.' });

  const id = parseVideoId(url);
  const type = req.query.type === 'audio' ? 'audio' : 'video';
  const height = Math.min(Math.max(parseInt(req.query.height, 10) || 720, 144), 2160);
  const bitrate = Math.min(Math.max(parseInt(req.query.bitrate, 10) || 192, 48), 320);
  const ext = type === 'audio' ? (HAS_FFMPEG ? 'mp3' : 'm4a') : 'mp4';

  const key = crypto
    .createHash('sha1')
    .update(`${id}|${type}|${height}|${bitrate}|${ext}`)
    .digest('hex')
    .slice(0, 20);

  const target = path.join(CACHE_DIR, `${key}.${ext}`);

  try {
    const d = await ytstreamFetchInfo(id);
    const title = d.title || 'video';

    if (fs.existsSync(target) && fs.statSync(target).size > 1024) {
      return sendFileWithRange(req, res, target, safeName(title, ext));
    }

    if (inflight.has(key)) {
      const f = await inflight.get(key);
      return sendFileWithRange(req, res, f, safeName(title, ext));
    }

    const task = (async () => {
      const formats = d.formats || [];
      const adaptive = d.adaptiveFormats || [];

      if (type === 'audio') {
        const audioList = adaptive
          .filter(f => f.url && f.mimeType && f.mimeType.startsWith('audio/'))
          .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));

        const chosen = audioList[0];
        if (!chosen || !chosen.url) {
          throw new Error('No audio stream returned by YTStream for this video.');
        }

        if (HAS_FFMPEG) {
          const rawAudio = path.join(CACHE_DIR, `${key}_raw.m4a`);
          await downloadStreamToFile(chosen.url, rawAudio);
          await runFfmpeg(['-i', rawAudio, '-vn', '-b:a', `${bitrate}k`, target]);
          fs.rmSync(rawAudio, { force: true });
        } else {
          await downloadStreamToFile(chosen.url, target);
        }
        return target;
      }

      // Video download: prefer muxed MP4 <= requested height
      const muxed = formats
        .filter(f => f.url && f.mimeType && f.mimeType.includes('video/mp4'))
        .sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));

      const exactOrLower = muxed.find(f => (Number(f.height) || 0) <= height) || muxed[0];

      if (exactOrLower && exactOrLower.url && (Number(exactOrLower.height) || 0) >= Math.min(height, 720)) {
        await downloadStreamToFile(exactOrLower.url, target);
        return target;
      }

      // High-res adaptive video + audio merge via ffmpeg
      if (HAS_FFMPEG) {
        const vList = adaptive
          .filter(f => f.url && f.mimeType && f.mimeType.includes('video/mp4'))
          .sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
        const aList = adaptive
          .filter(f => f.url && f.mimeType && f.mimeType.startsWith('audio/'))
          .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));

        const vPick = vList.find(f => (Number(f.height) || 0) <= height) || vList[0];
        const aPick = aList[0];
        if (vPick && aPick) {
          const rawV = path.join(CACHE_DIR, `${key}_v.mp4`);
          const rawA = path.join(CACHE_DIR, `${key}_a.m4a`);
          await Promise.all([
            downloadStreamToFile(vPick.url, rawV),
            downloadStreamToFile(aPick.url, rawA),
          ]);
          await runFfmpeg(['-i', rawV, '-i', rawA, '-c', 'copy', target]);
          fs.rmSync(rawV, { force: true });
          fs.rmSync(rawA, { force: true });
          return target;
        }
      }

      if (exactOrLower && exactOrLower.url) {
        await downloadStreamToFile(exactOrLower.url, target);
        return target;
      }

      throw new Error('No playable MP4 stream returned by YTStream for this video.');
    })()
      .catch(err => {
        for (const f of fs.readdirSync(CACHE_DIR)) {
          if (f.startsWith(key)) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
        }
        throw err;
      })
      .finally(() => inflight.delete(key));

    inflight.set(key, task);
    const file = await task;
    return sendFileWithRange(req, res, file, safeName(title, ext));
  } catch (e) {
    if (!res.headersSent) {
      return res.status(502).json({ error: e.message || 'Download failed.' });
    }
  }
});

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
          'YTPull API (YTStream) is running.\n-Created by Sahil Pathak</pre>'
      );
  });
}

app.listen(PORT, () => {
  console.log(`\n  YTPull (YTStream) running on http://localhost:${PORT}`);
  console.log(`  RapidAPI host: ${RAPIDAPI_HOST}  |  Key loaded: ${Boolean(RAPIDAPI_KEY)}  |  ffmpeg: ${HAS_FFMPEG ? 'yes' : 'no'}`);
  console.log(`  Created by Sahil Pathak\n`);
});
