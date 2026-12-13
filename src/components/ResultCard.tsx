import { useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Download,
  Play,
  Loader2,
  Music2,
  Film,
  Clock,
  Eye,
  X,
  CheckCircle2,
  Gauge,
  User,
  ExternalLink,
} from 'lucide-react'
import type { VideoInfo } from '../lib/api'
import { formatViews } from '../lib/api'
import { downloadWithProgress, prettyBytes, type Progress } from '../lib/download'

type Props = {
  info: VideoInfo
  onToast: (msg: string, kind?: 'error' | 'ok') => void
}

const QUALITY_LABEL: Record<number, string> = {
  2160: '4K',
  1440: '2K',
  1080: 'Full HD',
  720: 'HD',
  480: 'SD',
}

function qualityLabel(h: number) {
  return QUALITY_LABEL[h] ? `${h}p · ${QUALITY_LABEL[h]}` : `${h}p`
}

export function ResultCard({ info, onToast }: Props) {
  const [tab, setTab] = useState<'video' | 'audio'>('video')
  const heights = useMemo(() => {
    const clean = info.heights.filter(h => h >= 144 && h <= 2160)
    return clean.length ? clean : [1080, 720, 480, 360]
  }, [info.heights])

  const [height, setHeight] = useState<number>(() =>
    heights.includes(1080) ? 1080 : heights[0]
  )
  const [bitrate, setBitrate] = useState<number>(128)
  const [prog, setProg] = useState<Progress | null>(null)
  const [showPlayer, setShowPlayer] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const busy = prog !== null && prog.phase !== 'done'

  const startDownload = async () => {
    if (busy) return
    const ext = tab === 'audio' ? 'mp3' : 'mp4'
    const base =
      info.title.replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'ytpull'
    const filename = `${base}.${ext}`

    const params = new URLSearchParams({
      url: info.url || info.id,
      type: tab,
      height: String(height),
      bitrate: String(bitrate),
      title: info.title,
    })
    const url = `/api/download?${params.toString()}`

    const ctrl = new AbortController()
    abortRef.current = ctrl
    setProg({ phase: 'preparing', loaded: 0, total: null, speed: 0 })

    try {
      await downloadWithProgress(url, filename, setProg, ctrl.signal)
      onToast(`Saved ${filename}`, 'ok')
      setTimeout(() => setProg(null), 3500)
    } catch (e: unknown) {
      setProg(null)
      if ((e as { name?: string })?.name === 'AbortError') {
        onToast('Download cancelled.', 'ok')
      } else {
        onToast((e as Error)?.message || 'Download failed.', 'error')
      }
    } finally {
      abortRef.current = null
    }
  }

  const cancel = () => {
    abortRef.current?.abort()
  }

  const pct =
    prog && prog.total && prog.total > 0
      ? Math.min(100, Math.round((prog.loaded / prog.total) * 100))
      : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mt-7 overflow-hidden rounded-3xl border border-white/10 bg-[#101017]/90 shadow-2xl shadow-black/60 backdrop-blur-xl"
    >
      {/* Thumbnail / Inline Player */}
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        {showPlayer && info.platform === 'youtube' ? (
          <iframe
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${info.id}?autoplay=1`}
            title={info.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <>
            <img
              src={info.thumbnail}
              alt={info.title}
              className="h-full w-full object-cover"
              onError={e => {
                ;(e.currentTarget as HTMLImageElement).src =
                  info.platform === 'youtube'
                    ? `https://i.ytimg.com/vi/${info.id}/hqdefault.jpg`
                    : ''
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101017] via-transparent to-black/25" />

            <span className="absolute left-3.5 top-3.5 rounded-lg bg-black/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur">
              {info.platform}
            </span>

            {info.platform === 'youtube' ? (
              <button
                type="button"
                onClick={() => setShowPlayer(true)}
                aria-label="Preview video"
                className="group absolute inset-0 flex items-center justify-center"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/95 text-white shadow-xl shadow-rose-600/40 ring-8 ring-white/10 transition group-hover:scale-110">
                  <Play className="ml-0.5 h-7 w-7 fill-white" />
                </span>
              </button>
            ) : (
              <a
                href={info.url}
                target="_blank"
                rel="noreferrer"
                className="absolute right-3.5 top-3.5 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur hover:bg-black"
              >
                Open post <ExternalLink className="h-3 w-3" />
              </a>
            )}

            <span className="absolute bottom-3.5 right-3.5 rounded-lg bg-black/80 px-2.5 py-1 font-mono text-xs font-medium text-white backdrop-blur">
              {info.isLive ? 'LIVE' : info.durationLabel}
            </span>
          </>
        )}
      </div>

      {/* Metadata + Controls */}
      <div className="p-5 sm:p-6">
        <h2 className="line-clamp-2 text-lg font-semibold leading-snug text-white sm:text-xl">
          {info.title}
        </h2>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
          {info.channelUrl ? (
            <a
              href={info.channelUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-zinc-300 transition hover:text-white"
            >
              <User className="h-3.5 w-3.5 text-rose-400" />
              {info.author}
            </a>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
              <User className="h-3.5 w-3.5 text-rose-400" />
              {info.author}
            </span>
          )}
          {info.views > 0 && (
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" />
              {formatViews(info.views)}
            </span>
          )}
          {info.duration > 0 && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {info.durationLabel}
            </span>
          )}
        </div>

        {/* Format Tabs */}
        <div className="mt-5 inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          <button
            type="button"
            onClick={() => setTab('video')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
              tab === 'video'
                ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Video
          </button>
          <button
            type="button"
            onClick={() => setTab('audio')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
              tab === 'audio'
                ? 'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Music2 className="h-3.5 w-3.5" />
            Audio
          </button>
        </div>

        {/* Quality / Bitrate Pills */}
        {tab === 'video' ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {heights.map(h => {
              const active = height === h
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHeight(h)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-rose-500/70 bg-rose-500/15 text-white shadow-inner shadow-rose-500/10'
                      : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {qualityLabel(h)}
                </button>
              )
            })}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {[128, 192, 256, 320].map(b => {
              const active = bitrate === b
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBitrate(b)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-rose-500/70 bg-rose-500/15 text-white shadow-inner shadow-rose-500/10'
                      : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {b} kbps · MP3
                </button>
              )
            })}
          </div>
        )}

        {/* Live Progress */}
        {prog && (
          <div className="mt-5 rounded-2xl border border-white/10 bg-black/40 p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-zinc-200">
                {prog.phase === 'done' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Download complete
                  </>
                ) : prog.phase === 'preparing' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                    Server is preparing your file…
                  </>
                ) : (
                  <>
                    <Gauge className="h-4 w-4 text-rose-400" />
                    {prettyBytes(prog.loaded)}
                    {prog.total ? ` / ${prettyBytes(prog.total)}` : ''}
                  </>
                )}
              </span>

              <span className="font-mono text-[11px] text-zinc-400">
                {prog.phase === 'downloading' && prog.speed > 0 && (
                  <>{prettyBytes(prog.speed)}/s · </>
                )}
                {pct !== null ? `${pct}%` : ''}
              </span>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
              {pct !== null ? (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              ) : (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-rose-500 to-pink-500" />
              )}
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            disabled={busy || info.isLive}
            onClick={startDownload}
            className="flex flex-1 items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-600/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {prog?.phase === 'preparing' ? 'Preparing…' : 'Downloading…'}
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                {info.isLive
                  ? 'Live streams cannot be downloaded'
                  : tab === 'video'
                    ? `Download ${height}p MP4`
                    : `Download ${bitrate} kbps MP3`}
              </>
            )}
          </button>

          {busy && (
            <button
              type="button"
              onClick={cancel}
              aria-label="Cancel download"
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
          First click warms the file up — YouTube streams it to the server, then it flies to
          you. Grabbing the same video again is instant.
        </p>
      </div>
    </motion.div>
  )
}
