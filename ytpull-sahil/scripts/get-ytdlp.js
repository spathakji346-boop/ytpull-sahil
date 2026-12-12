/**
 * Makes sure a working yt-dlp binary exists, so `npm install` alone is enough.
 * Order used by the server:
 *   1. YTDLP_PATH env var
 *   2. ./bin/yt-dlp  (downloaded by this script)
 *   3. yt-dlp on the system PATH
 *
 * Created by Sahil Pathak
 */
import fs from 'node:fs'
import path from 'node:path'
import https from 'node:https'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const binDir = path.join(root, 'bin')
const isWin = process.platform === 'win32'
const target = path.join(binDir, isWin ? 'yt-dlp.exe' : 'yt-dlp')

function onPath() {
  try {
    execFileSync(isWin ? 'where' : 'which', ['yt-dlp'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

if (fs.existsSync(target)) {
  process.exit(0)
}
if (onPath()) {
  console.log('[ytpull] yt-dlp already installed on this machine ✓')
  process.exit(0)
}

const asset =
  process.platform === 'win32'
    ? 'yt-dlp.exe'
    : process.platform === 'darwin'
      ? 'yt-dlp_macos'
      : 'yt-dlp_linux'

const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`

fs.mkdirSync(binDir, { recursive: true })
console.log(`[ytpull] downloading yt-dlp (${asset}) …`)

function download(u, redirects = 0) {
  if (redirects > 6) {
    console.warn('[ytpull] too many redirects while fetching yt-dlp — skipping')
    process.exit(0)
  }
  https
    .get(u, { headers: { 'User-Agent': 'ytpull-installer' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download(res.headers.location, redirects + 1)
      }
      if (res.statusCode !== 200) {
        console.warn(`[ytpull] could not download yt-dlp (${res.statusCode}). Install it manually with: pip install -U yt-dlp`)
        return process.exit(0)
      }
      const out = fs.createWriteStream(target)
      res.pipe(out)
      out.on('finish', () => {
        out.close(() => {
          try {
            fs.chmodSync(target, 0o755)
          } catch {
            /* windows does not need this */
          }
          console.log('[ytpull] yt-dlp ready ✓')
          process.exit(0)
        })
      })
    })
    .on('error', e => {
      console.warn(`[ytpull] yt-dlp download failed: ${e.message}`)
      process.exit(0)
    })
}

download(url)
