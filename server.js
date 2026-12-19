/**
 * YTPull API — Turbo v7 (Parallel Race + In-Memory Cache + Direct Redirect)
 * -------------------------------------------------------------------------
 * - Eliminates 50s white-screen hang by racing Cobalt APIs with 6s timeout
 * - Uses in-memory cache (8 min) for instant repeat downloads
 * - Direct 302 redirect to CDN so downloads run at full device 5G speed
 * - Keeps strict MIME headers on proxied responses to avoid Android .bin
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
  process.env.RAPIDAPI_HOST || 'youtube-mp3-audio-video-downloader.p.rapidapi.com'
).trim();
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

const app = express();
app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(express.json({ limit: '16kb' }));

/* ------------------------------------------------------------------ */
/* fast in-memory cache (8 minutes TTL)                               */
/* ------------------------------------------------------------------ */

const CACHE_TTL_MS = 8 * 60 * 1000;
const dlCache = new Map();

function getCached(key) {
  const entry = dlCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.exp) {
    dlCache.delete(key);
    return null;
  }
  return entry.val;
}

function setCached(key, val) {
  dlCache.set(key, { val, exp: Date.now() + CACHE_TTL_MS });
  if (dlCache.size > 200) {
    const firstKey = dlCache.keys().next().value;
    dlCache.delete(firstKey);
  }
}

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

async function fetchJson(url, options = {}, timeoutMs = 45000) {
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

async function getAudioFromRapidApi(id) {
  if (!RAPIDAPI_KEY) {
    throw new Error('RAPIDAPI_KEY is missing in Render Environment Variables.');
  }
  const apiUrl = `https://${RAPIDAPI_HOST}/get_m4a_download_link/${encodeURIComponent(id)}`;
  const data = await fetchJson(
    apiUrl,
    {
      headers: {
        'x-rapidapi-key': RAPIDAPI_KEY,
        'x-rapidapi-host': RAPIDAPI_HOST,
      },
    },
    45000
  );
  const fileUrl = data?.file || data?.reserved_file || data?.url || data?.link;
  if (!fileUrl) {
    throw new Error('Audio link not found in RapidAPI response.');
  }
  return {
    url: fileUrl,
    fallbackUrl: data?.reserved_file || null,
    ext: fileUrl.includes('.mp3') ? 'mp3' : 'm4a',
  };
}

// Races multiple Cobalt instances in parallel with a tight 6s timeout
async function getVideoFromCobaltFast(ytUrl, height = 360) {
  const endpoints = [
    'https://api.cobalt.tools/',
    'https://cobalt-api.kwiatekmiki.com/',
  ];

  const attempt = async (ep) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(ep, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: ytUrl,
          videoQuality: String(height),
          youtubeVideoCodec: 'h264',
          downloadMode: 'auto',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.url) {
        return { url: data.url, fallbackUrl: null, ext: 'mp4' };
      }
      throw new Error('No URL in Cobalt response');
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await Promise.any(endpoints.map(attempt));
  } catch {
    return null;
  }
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
    engine: 'turbo-v7-parallel-redirect',
    hasKey: Boolean(RAPIDAPI_KEY),
    host: RAPIDAPI_HOST,
    cacheSize: dlCache.size,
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
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const meta = await fetchJson(oembedUrl, {}, 10000);

    return res.json({
      id,
      title: meta.title || 'YouTube Video',
      author: meta.author_name || '',
      channelUrl: meta.author_url || '',
      duration: 0,
      durationLabel: formatDuration(0),
      views: 0,
      likes: 0,
      uploaded: '',
      thumbnail:
        meta.thumbnail_url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      heights: [1080, 720, 480, 360],
      isLive: false,
    });
  } catch (e) {
    return res.status(502).json({ error: e.message || 'Could not fetch video info.' });
  }
});

app.get('/api/download', async (req, res) => {
  const url = normalisedUrl(req.query.url);
  if (!url) return res.status(400).json({ error: 'Invalid YouTube link.' });

  const id = parseVideoId(url);
  const type = req.query.type === 'audio' ? 'audio' : 'video';
  const height = Math.min(Math.max(parseInt(req.query.height, 10) || 360, 144), 2160);
  const rawTitle =
    String(req.query.title || 'ytpull')
      .replace(/[\\/:*?"<>|]+/g, '')
      .trim()
      .slice(0, 80) || 'ytpull';

  const cacheKey = `${id}:${type}:${type === 'video' ? height : 'audio'}`;

  try {
    let dl = getCached(cacheKey);

    if (!dl) {
      if (type === 'video') {
        dl = await getVideoFromCobaltFast(url, height);
      }
      if (!dl) {
        dl = await getAudioFromRapidApi(id);
      }
      setCached(cacheKey, dl);
    }

    // Fast path: direct 302 redirect to CDN (full phone 5G speed, no Render bottleneck)
    if (req.query.proxy !== '1' && dl.url) {
      return res.redirect(302, dl.url);
    }

    // Optional proxy fallback with strict MIME headers to prevent Android .bin
    let upstream = await fetch(dl.url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      },
    });

    if (!upstream.ok && dl.fallbackUrl) {
      upstream = await fetch(dl.fallbackUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        },
      });
    }

    if (!upstream.ok) {
      return res.redirect(302, dl.fallbackUrl || dl.url);
    }

    const isMp4 = dl.ext === 'mp4';
    const contentType = isMp4 ? 'video/mp4' : dl.ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4';
    const finalExt = isMp4 ? 'mp4' : dl.ext === 'mp3' ? 'mp3' : 'm4a';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${rawTitle}.${finalExt}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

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
          'YTPull API (Turbo v7) is running.\n-Created by Sahil Pathak</pre>'
      );
  });
}

app.listen(PORT, () => {
  console.log(`\n  YTPull (Turbo v7) running on http://localhost:${PORT}`);
  console.log(`  RapidAPI host: ${RAPIDAPI_HOST}  |  Key loaded: ${Boolean(RAPIDAPI_KEY)}\n`);
});
