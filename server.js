/**
 * YTPull API — All-in-One Media Downloader (YouTube, Instagram, Snapchat)
 * -----------------------------------------------------------------------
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
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const local = path.join(__dirname, 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  if (fs.existsSync(local)) return local;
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

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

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

function spawnYtdlp(args, { timeoutMs = 45000 } = {}) {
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

async function runYtdlp(args, { platform = 'youtube', timeoutMs = 45000 } = {}) {
  if (platform !== 'youtube') {
    return await spawnYtdlp(
      [
        '--force-ipv4',
        '--no-check-certificates',
        '--user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        ...args,
      ],
      { timeoutMs }
    );
  }

  const cookies = getCookieArgs();
  const attempts = [
    ...(cookies.length > 0
      ? [
          ['--force-ipv4', '--no-check-certificates', '--extractor-args', 'youtube:player_client=tv_embedded,mweb', ...cookies, ...args],
          ['--force-ipv4', '--no-check-certificates', '--extractor-args', 'youtube:player_client=web_creator,mweb', ...cookies, ...args],
        ]
      : []),
    ['--force-ipv4', '--no-check-certificates', '--extractor-args', 'youtube:player_client=android_vr', ...args],
  ];

  let lastErr;
  for (const cmdArgs of attempts) {
    try {
      return await spawnYtdlp(cmdArgs, { timeoutMs });
    } catch (e) {
      lastErr = e;
      if (!/Sign in to confirm|not a bot|Failed to extract|reloaded|format is not available|age|403/i.test(e.message)) {
        throw e;
      }
    }
  }
  throw lastErr;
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
        '-f', 'ba/b[height<=360]/b',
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
      args: ['-f', 'bv*+ba/b[ext=mp4]/b', '--merge-output-format', 'mp4'],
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
      `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/bv*[height<=${h}]+ba/b[height<=${h}]/b`,
      '--merge-output-format', 'mp4',
    ],
  };
}

async function prepareFile(media, job, key) {
  const target = path.join(CACHE_DIR, `${key}.${job.ext}`);

  if (fs.existsSync(target) && fs.statSync(target).size > 0) return target;
  if (inflight.has(key)) return inflight.get(key);

  const template = path.join(CACHE_DIR, `${key}.%(ext)s`);
  const cookies = getCookieArgs();

  const attempt = (extraArgs) =>
    new Promise((resolve, reject) => {
      const args = [
        '--force-ipv4',
        ...extraArgs,
        ...job.args,
        '--no-playlist',
        '--no-warnings',
        '--no-check-certificates',
        '--no-part',
        '--concurrent-fragments', '4',
        '--buffer-size', '16K',
        '--retries', '3',
        '--fragment-retries', '3',
        '--socket-timeout', '20',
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
      ...(cookies.length > 0
        ? [
            ['--extractor-args', 'youtube:player_
