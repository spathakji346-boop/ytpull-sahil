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
import { buildDownloadUrl, formatViews } from '../lib/api'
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
    const list = (info.heights || []).filter(h => h >= 144 && h <= 2160)
    return list.length ? list : [720, 360]
  }, [info.heights])

  const [height, setHeight] = useState<number>(heights.includes(720) ? 720 : heights[0])
  const [bitrate, setBitrate] = useState<number>(192)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const uploadingDate = info.uploaded
    ? `${info.uploaded.slice(0, 4)}-${info.uploaded.slice(4, 6)}-${info.uploaded.slice(6, 8)}`
    : ''

  async function startDownload() {
    if (busy) return
    const controller = new AbortController()
    abortRef.current = controller
    setBusy(true)
    setProgress({ phase: 'preparing', loaded: 0, total: 0, percent: 0, speedBps: 0 })

    const baseUrl = buildDownloadUrl({ videoId: info.id, type: tab, height, bitrate })
    const sep = baseUrl.includes('?') ? '&' : '?'
    const url = `${baseUrl}${sep}title=${encodeURIComponent(info.title)}`
    const name = `${info.title}.${tab === 'video' ? 'mp4' : 'mp3'}`

    try {
      await downloadWithProgress(url, name, p => setProgress(p), controller.signal)
      onToast('Saved to your downloads ✓', 'ok')
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        onToast('Download cancelled', 'error')
      } else {
        onToast((e as Error).message || 'Download failed', 'error')
      }
    } finally {
      setBusy(false)
      abortRef.current = null
      setTimeout(() => setProgress(null), 2500)
    }
  }

  function cancel() {
    abortRef.current?.abort()
  }

  const pct = progress?.percent ?? 0
  const phaseText =
    progress?.phase === 'preparing'
      ? 'Server is preparing your file…'
      : progress?.phase === 'saving'
        ? 'Saving…'
        : progress?.phase === 'done'
          ? 'Done ✓'
          : `${prettyBytes(progress?.loaded ?? 0)}${progress?.total ? ` / ${prettyBytes(progress.total)}` : ''}`

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="container-fluid mt-2"
    >
      <div className="glass-card overflow-hidden p-[clamp(0.7rem,2vw,1rem)]">
        <div className="grid gap-[clamp(0.9rem,2.4vw,1.5rem)] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {/* thumbnail / player */}
          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
            {playing ? (
              <iframe
                className="absolute inset-0 h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${info.id}?autoplay=1&rel=0`}
                title={info.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="group absolute inset-0 h-full w-full"
                aria-label="Preview video"
              >
                <img
                  src={info.thumbnail}
                  alt={info.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary-main/90 shadow-[0_10px_40px_-8px_rgba(255,61,87,0.9)] backdrop-blur transition-transform duration-300 group-hover:scale-110">
                  <Play size={22} className="ml-0.5 text-white" fill="currentColor" />
                </span>
                <span className="absolute bottom-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[0.7rem] font-medium text-white">
                  {info.durationLabel}
                </span>
              </button>
            )}
          </div>

          {/* details */}
          <div className="flex min-w-0 flex-col">
            <h2 className="line-clamp-2 font-title text-[clamp(1rem,2.4vw,1.28rem)] font-semibold leading-snug text-text-white">
              {info.title}
            </h2>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.78rem] text-text-dark">
              <span className="inline-flex items-center gap-1.5 font-medium text-text-2">
                <User size={13} strokeWidth={2} />
                {info.author}
              </span>
              {info.views > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Eye size={13} strokeWidth={2} />
                  {formatViews(info.views)}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock size={13} strokeWidth={2} />
                {info.durationLabel}
              </span>
              {uploadingDate && <span className="font-mono text-[0.72rem]">{uploadingDate}</span>}
              {info.channelUrl && (
                <a
                  href={info.channelUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="link-underline inline-flex items-center gap-1 text-text-dark hover:text-primary-light"
                >
                  Channel <ExternalLink size={11} />
                </a>
              )}
            </div>

            {/* tabs */}
            <div className="mt-4 inline-flex w-fit items-center gap-1 rounded-xl border border-white/[0.07] bg-black/30 p-1">
              <button
                onClick={() => setTab('video')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8rem] font-semibold transition-all ${
                  tab === 'video'
                    ? 'bg-primary-main text-white shadow-[0_6px_18px_-6px_rgba(255,61,87,0.9)]'
                    : 'text-text-dark hover:text-text-white'
                }`}
              >
                <Film size={14} strokeWidth={2.2} /> Video
              </button>
              <button
                onClick={() => setTab('audio')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8rem] font-semibold transition-all ${
                  tab === 'audio'
                    ? 'bg-accent-main text-[#1a1200] shadow-[0_6px_18px_-6px_rgba(255,176,32,0.9)]'
                    : 'text-text-dark hover:text-text-white'
                }`}
              >
                <Music2 size={14} strokeWidth={2.2} /> Audio
              </button>
            </div>

            {/* quality chips */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tab === 'video'
                ? heights.map(h => (
                    <button
                      key={h}
                      onClick={() => setHeight(h)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[0.76rem] font-semibold transition-all ${
                        height === h
                          ? 'border-primary-main/60 bg-primary-main/15 text-primary-mist'
                          : 'border-white/[0.07] bg-white/[0.02] text-text-dark hover:border-white/20 hover:text-text-white'
                      }`}
                    >
                      {qualityLabel(h)}
                    </button>
                  ))
                : [320, 192, 128].map(b => (
                    <button
                      key={b}
                      onClick={() => setBitrate(b)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[0.76rem] font-semibold transition-all ${
                        bitrate === b
                          ? 'border-accent-main/60 bg-accent-main/15 text-accent-light'
                          : 'border-white/[0.07] bg-white/[0.02] text-text-dark hover:border-white/20 hover:text-text-white'
                      }`}
                    >
                      {b} kbps
                    </button>
                  ))}
            </div>

            <div className="mt-auto pt-4">
              {progress && (
                <div className="mb-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[0.74rem]">
                    <span className="flex min-w-0 items-center gap-1.5 text-text-2">
                      {busy ? (
                        <Loader2 size={12} className="animate-spin text-primary-main" />
                      ) : (
                        <CheckCircle2 size={12} className="text-[#4ade80]" />
                      )}
                      <span className="truncate">{phaseText}</span>
                    </span>
                    <span className="shrink-0 font-mono text-text-dark">
                      {progress.speedBps > 0 && (
                        <span className="mr-2 inline-flex items-center gap-1">
                          <Gauge size={11} /> {prettyBytes(progress.speedBps)}/s
                        </span>
                      )}
                      {pct > 0 ? `${Math.floor(pct)}%` : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-200 ${
                        progress.phase === 'preparing'
                          ? 'w-1/3 animate-pulse bg-primary-main/60'
                          : 'bg-gradient-to-r from-primary-main to-accent-main'
                      }`}
                      style={progress.phase === 'preparing' ? undefined : { width: `${pct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button onClick={startDownload} disabled={busy} className="btn-primary min-w-[180px] flex-1">
                  {busy ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} strokeWidth={2.4} />}
                  {busy
                    ? 'Downloading…'
                    : `Download ${tab === 'video' ? `${height}p MP4` : `${bitrate} kbps MP3`}`}
                </button>
                {busy && (
                  <button onClick={cancel} className="btn-ghost" aria-label="Cancel download">
                    <X size={15} /> Cancel
                  </button>
                )}
              </div>
              <p className="mt-2 text-[0.7rem] leading-relaxed text-text-dark">
                First click warms the file up — YouTube streams it to the server, then it flies to you.
                Grabbing the same video again is instant.
              </p>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
