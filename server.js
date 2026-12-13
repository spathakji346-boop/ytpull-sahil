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

/* Fast oEmbed fallback if YouTube throttles metadata on datacenter IP */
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
      return { ext: 'mp4', args: ['-f
