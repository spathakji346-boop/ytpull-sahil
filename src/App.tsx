import { useEffect, useRef, useState } from 'react'
import {
  Search,
  Clipboard,
  Download,
  Loader2,
  Film,
  Music2,
  Smartphone,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { ResultCard } from './components/ResultCard'
import type { VideoInfo } from './lib/api'

type SearchItem = {
  id: string
  title: string
  author: string
  durationLabel: string
  thumbnail: string
  url: string
}

type Mode = 'video' | 'shorts' | 'mp3'

const YT_REGEX = /(youtube\.com\/(watch|shorts|embed|live)|youtu\.be\/)/i

export default function App() {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<Mode>('video')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState<VideoInfo | null>(null)
  const [results, setResults] = useState<SearchItem[]>([])
  const [toast, setToast] = useState<{ msg: string; kind: 'error' | 'ok' } | null>(null)
  const lastAutoFetched = useRef('')

  const showToast = (msg: string, kind: 'error' | 'ok' = 'error') => {
    setToast({ msg, kind })
    setTimeout(() => setToast(null), 4000)
  }

  const handleFetch = async (rawValue?: string) => {
    const q = (rawValue ?? input).trim()
    if (!q) {
      showToast('Paste a YouTube link or enter a song name.', 'error')
      return
    }

    setLoading(true)
    setInfo(null)
    setResults([])

    try {
      if (YT_REGEX.test(q)) {
        const res = await fetch(`/api/info?url=${encodeURIComponent(q)}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not fetch video info.')
        setInfo({
          ...data,
          url: q,
          platform: 'youtube',
        })
      } else {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Search failed.')
        setResults(data.results || [])
      }
    } catch (e: unknown) {
      showToast((e as Error)?.message || 'Something went wrong.', 'error')
    } finally {
      setLoading(false)
    }
  }

  // Auto-fetch instantly when a valid YouTube link is pasted or typed
  useEffect(() => {
    const trimmed = input.trim()
    if (YT_REGEX.test(trimmed) && trimmed !== lastAutoFetched.current) {
      lastAutoFetched.current = trimmed
      const timer = setTimeout(() => handleFetch(trimmed), 250)
      return () => clearTimeout(timer)
    }
  }, [input])

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text) {
        setInput(text)
        if (YT_REGEX.test(text.trim())) {
          lastAutoFetched.current = text.trim()
          handleFetch(text.trim())
        }
      }
    } catch {
      showToast('Clipboard access blocked. Paste manually in the box.', 'error')
    }
  }

  const selectSearchItem = (item: SearchItem) => {
    setInput(item.url)
    lastAutoFetched.current = item.url
    setResults([])
    handleFetch(item.url)
  }

  return (
    <div className="min-h-screen bg-[#0c081a] text-white selection:bg-purple-500 selection:text-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0c081a]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-600 shadow-lg shadow-purple-600/30">
              <Download className="h-5 w-5 text-white" />
            </div>
            <div className="leading-tight">
              <p className="text-base font-bold tracking-tight">YTPull</p>
              <p className="text-[10px] font-medium uppercase tracking-widest text-purple-300">
                by Sahil Pathak
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/30 bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-200">
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Fetch Active
          </span>
        </div>
      </header>

      {/* Hero Section: Dark Purple-Neon + Sahil's Photo on the Side */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-purple-600/30 blur-[120px]" />
        <div className="pointer-events-none absolute -right-24 top-10 h-80 w-80 rounded-full bg-fuchsia-600/25 blur-[120px]" />

        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-12 md:py-14">
          {/* Left: Clean SnapAny-style Downloader Box */}
          <div className="md:col-span-7">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-purple-200">
              Fast • Free • No Ads
            </p>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              YouTube Video &{' '}
              <span className="bg-gradient-to-r from-purple-400 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent">
                Shorts Downloader
              </span>
            </h1>
            <p className="mt-3 max-w-xl text-sm text-zinc-300 sm:text-base">
              Paste any YouTube link — details fetch automatically. Download clean HD MP4 videos, Shorts, or MP3 audio right in your browser.
            </p>

            {/* SnapAny-style Tabs */}
            <div className="mt-6 flex items-center gap-5 border-b border-white/10 text-sm font-medium">
              <button
                type="button"
                onClick={() => setMode('video')}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 transition ${
                  mode === 'video'
                    ? 'border-purple-400 text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Film className="h-4 w-4" />
                Video
              </button>
              <button
                type="button"
                onClick={() => setMode('shorts')}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 transition ${
                  mode === 'shorts'
                    ? 'border-purple-400 text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                Shorts
              </button>
              <button
                type="button"
                onClick={() => setMode('mp3')}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 transition ${
                  mode === 'mp3'
                    ? 'border-purple-400 text-white'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Music2 className="h-4 w-4" />
                MP3 Audio
              </button>
            </div>

            {/* Auto-fetch Input Bar */}
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-300" />
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleFetch()}
                  placeholder={
                    mode === 'shorts'
                      ? 'Paste YouTube Shorts link here...'
                      : mode === 'mp3'
                        ? 'Paste link or search song for MP3...'
                        : 'Paste YouTube link or search song...'
                  }
                  className="w-full rounded-2xl border border-white/15 bg-white/[0.06] py-3.5 pl-10 pr-24 text-sm text-white placeholder-zinc-400 outline-none transition focus:border-purple-400 focus:bg-white/[0.09]"
                />
                <button
                  type="button"
                  onClick={handlePaste}
                  className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                >
                  <Clipboard className="h-3.5 w-3.5" />
                  Paste
                </button>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleFetch()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-purple-700/35 transition hover:brightness-110 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Fetching...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Download
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Sahil's Portrait Photo Card */}
          <div className="flex justify-center md:col-span-5 md:justify-end">
            <div className="relative w-64 overflow-hidden rounded-3xl border border-purple-400/35 bg-[#150f2b] p-2 shadow-2xl shadow-purple-900/50 sm:w-72">
              <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-black">
                <img
                  src="/sahil.jpg"
                  alt="Sahil Pathak"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c081a] via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="text-sm font-bold text-white">Sahil Pathak</p>
                  <p className="text-[11px] text-purple-200">Creator of YTPull</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6">
        {/* Toast Message */}
        {toast && (
          <div
            className={`mb-4 flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm ${
              toast.kind === 'error'
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-100'
                : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
            }`}
          >
            {toast.kind === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        {/* Fetched Result Card */}
        {info && <ResultCard info={info} onToast={showToast} />}

        {/* Search Results Grid */}
        {results.length > 0 && (
          <div className="mt-6">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-purple-300">
              Search Results
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {results.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSearchItem(item)}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 text-left transition hover:border-purple-400/50 hover:bg-white/[0.08]"
                >
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="h-16 w-28 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-semibold text-white">
                      {item.title}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-zinc-400">
                      {item.author} • {item.durationLabel}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 4-Step Guide (NoticeSound Style) */}
        <section className="mt-12 rounded-3xl border border-white/10 bg-[#120c26]/80 p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-purple-400">
            How it works
          </p>
          <h2 className="mt-1 text-2xl font-bold text-white">
            Download in 4 simple steps
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              ['1', 'Copy any YouTube video or Shorts link'],
              ['2', 'Paste it in the box — it auto-fetches instantly'],
              ['3', 'Choose HD MP4 video or MP3 audio quality'],
              ['4', 'Tap Download and save straight to your phone'],
            ].map(([num, label]) => (
              <div key={num} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-purple-400/40 bg-purple-500/15 text-sm font-bold text-purple-200">
                  {num}
                </span>
                <p className="text-sm text-zinc-200">{label}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
