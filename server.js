/**
 * YTPull API — RapidAPI (YTStream) Strict Proxy + Direct Search Edition
 * ---------------------------------------------------------------------
 * - Removes 302 redirects to avoid googlevideo.com HTTP 403 pages
 * - Streams directly through Render with YouTube Referer/Origin headers
 * - Uses direct YouTube HTML parsing for /api/search
 *
 * Created by Sahil Pathak
 * GitHub: https://github.com/spathakji346-boop/ytpull-sahil
 */

import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8787;
const DIST = path.join(__dirname, 'dist');

const RAPIDAPI_KEY = (process.env.RAPIDAPI_KEY || '').trim();
const RAPIDAPI_HOST = (
  process.env.RAPIDAPI_HOST || 'ytstream-download-youtube-videos.p.rapidapi.com'
).trim();
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

const app = express();
app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json({ limit: '16kb' }));

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

const YT_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
];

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
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {
      /* ignore */
    }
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
    engine: 'ytstream-strict-proxy',
    hasKey: Boolean(RAPIDAPI_KEY),
    host: RAPIDAPI_HOST,
    uptime: process.uptime(),
  });
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Enter a song or video name.' });

  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timer);

    const html = await resp.text();
    const match = html.match(/var ytInitialData = ({.*?});<\/script>/s);
    if (!match) {
      return res.status(502).json({ error: 'Could not parse YouTube search results.' });
    }

    const data = JSON.parse(match[1]);
    const contents =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
        ?.sectionListRenderer?.contents || [];

    const results = [];
    for (const section of contents) {
      const items = section?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const v = item?.videoRenderer;
        if (!v || !v.videoId) continue;
        results.push({
          id: v.videoId,
          title: v.title?.runs?.map(r => r.text).join('') || 'Untitled',
          author: v.ownerText?.runs?.[0]?.text || '',
          duration: 0,
          durationLabel: v.lengthText?.simpleText || '0:00',
          views: 0,
          thumbnail:
            v.thumbnail?.thumbnails?.[v.thumbnail.thumbnails.length - 1]?.url ||
            `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
          url: `https://www.youtube.com/watch?v=${v.videoId}`,
        });
        if (results.length >= 8) break;
      }
      if (results.length >= 8) break;
    }

    if (results.length === 0) {
      return res.status(404).json({ error: 'No songs found. Try pasting a YouTube link.' });
    }

    return res.json({ results });
  } catch (e) {
    return res.status(502).json({ error: `Search failed: ${e.message}` });
  }
});

app.get('/api/info', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) {
    return res
      .status(400)
      .json({ error: 'That does not look like a YouTube link. Paste a full video URL.' });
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
    if (heights.size === 0) [720, 480, 360].forEach(h => heights.add(h));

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

app.get('/api/download', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) return res.status(400).json({ error: 'Invalid YouTube link.' });

  const id = parseVideoId(url);
  const type = req.query.type === 'audio' ? 'audio' : 'video';
  const height = Math.min(Math.max(parseInt(req.query.height, 10) || 720, 144), 2160);
  const rawTitle =
    String(req.query.title || 'ytpull')
      .replace(/[\\/:*?"<>|]+/g, '')
      .trim()
      .slice(0, 80) || 'ytpull';

  try {
    const d = await ytstreamFetchInfo(id);
    const formats = d.formats || [];
    const adaptive = d.adaptiveFormats || [];

    let chosen = null;
    let ext = 'mp4';

    if (type === 'audio') {
      const audioList = adaptive
        .filter(f => f.url && f.mimeType && f.mimeType.startsWith('audio/'))
        .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
      chosen = audioList[0];
      ext = 'mp3';
    } else {
      const muxed = formats
        .filter(f => f.url && f.mimeType && f.mimeType.includes('video/mp4'))
        .sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
      chosen = muxed.find(f => (Number(f.height) || 0) <= height) || muxed[0];

      if (!chosen) {
        const vList = adaptive
          .filter(f => f.url && f.mimeType && f.mimeType.includes('video/mp4'))
          .sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
        chosen = vList.find(f => (Number(f.height) || 0) <= height) || vList[0];
      }
      ext = 'mp4';
    }

    if (!chosen || !chosen.url) {
      return res.status(502).json({ error: 'No playable stream returned by YTStream.' });
    }

    // Strict proxy through Render (no 302 redirect to googlevideo.com)
    const upstream = await fetch(chosen.url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://www.youtube.com/',
        Origin: 'https://www.youtube.com',
      },
    });

    if (!upstream.ok) {
      return res.status(502).json({
        error: `YouTube ne is stream ko block kar diya (HTTP ${upstream.status}). Kisi dusri quality (360p/720p) ya Audio try karein.`,
      });
    }

    const contentType =
      type === 'audio' ? 'audio/mpeg' : upstream.headers.get('content-type') || 'video/mp4';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${rawTitle}.${ext}"`);

    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);

    Readable.fromWeb(upstream.body).pipe(res);
  } catch (e) {
    return res.status(502).json({ error: e.message || 'Download failed.' });
  }
});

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
          'YTPull API (Strict Proxy) is running.\n-Created by Sahil Pathak</pre>'
      );
  });
}

app.listen(PORT, () => {
  console.log(`\n  YTPull (Strict Proxy) running on http://localhost:${PORT}`);
  console.log(`  RapidAPI host: ${RAPIDAPI_HOST}  |  Key loaded: ${Boolean(RAPIDAPI_KEY)}\n`);
});
