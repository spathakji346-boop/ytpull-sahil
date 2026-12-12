/**
 * Everything that talks to the YTPull API lives here.
 * Created by Sahil Pathak
 */

export type VideoInfo = {
  id: string
  title: string
  author: string
  channelUrl: string
  duration: number
  durationLabel: string
  views: number
  likes: number
  uploaded: string
  thumbnail: string
  heights: number[]
  isLive: boolean
}

const API_KEY = 'ytpull_api_base'

/** The backend URL. Change it in the ⚙️ settings panel — no rebuild needed. */
export function getApiBase(): string {
  const saved = localStorage.getItem(API_KEY)
  if (saved) return saved.replace(/\/+$/, '')
  const env = import.meta.env.VITE_API_BASE as string | undefined
  if (env) return env.replace(/\/+$/, '')
  // same origin: the site and the API ship together, one URL, nothing to configure
  return ''
}

export function setApiBase(url: string) {
  const clean = url.trim().replace(/\/+$/, '')
  if (clean) localStorage.setItem(API_KEY, clean)
  else localStorage.removeItem(API_KEY)
}

export function isDefaultApi(): boolean {
  return !localStorage.getItem(API_KEY) && !import.meta.env.VITE_API_BASE
}

export function parseYouTubeId(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (/^[\w-]{11}$/.test(value)) return value
  try {
    const url = new URL(value.startsWith('http') ? value : `https://${value}`)
    const host = url.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0]
      return id && /^[\w-]{11}$/.test(id) ? id : null
    }
    if (!/^(m\.|music\.)?youtube\.com$/.test(host)) return null
    const v = url.searchParams.get('v')
    if (v && /^[\w-]{11}$/.test(v)) return v
    const m = url.pathname.match(/\/(?:shorts|embed|live|v)\/([\w-]{11})/)
    return m ? m[1] : null
  } catch {
    return null
  }
}

export async function fetchInfo(rawUrl: string, signal?: AbortSignal): Promise<VideoInfo> {
  const id = parseYouTubeId(rawUrl)
  if (!id) throw new Error('That does not look like a YouTube link. Paste a full video URL.')

  const res = await fetch(
    `${getApiBase()}/api/info?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
    { signal }
  )
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Server replied ${res.status}`)
  return data as VideoInfo
}

export function buildDownloadUrl(opts: {
  videoId: string
  type: 'video' | 'audio'
  height?: number
  bitrate?: number
}): string {
  const p = new URLSearchParams({
    url: `https://www.youtube.com/watch?v=${opts.videoId}`,
    type: opts.type,
  })
  if (opts.type === 'video') p.set('height', String(opts.height ?? 720))
  else p.set('bitrate', String(opts.bitrate ?? 192))
  return `${getApiBase()}/api/download?${p.toString()}`
}

export async function pingApi(): Promise<boolean> {
  try {
    const res = await fetch(`${getApiBase()}/api/health`, { signal: AbortSignal.timeout(4000) })
    return res.ok
  } catch {
    return false
  }
}

export function formatViews(n: number): string {
  if (!n) return '—'
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B views`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K views`
  return `${n} views`
}
