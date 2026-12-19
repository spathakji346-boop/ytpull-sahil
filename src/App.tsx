import { useEffect, useRef, useState } from 'react'
import {
  Search,
  Clipboard,
  Loader2,
  X,
  Film,
  Music2,
  Zap,
  AlertCircle,
  CheckCircle2,
  Play,
  Download,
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

const YT_REGEX = /(youtube\.com\/(watch|shorts|embed|live)|youtu\.be\/)/i

export default function App() {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState<VideoInfo | null>(null)
  const [results, setResults] = useState<SearchItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; kind: 'error' | 'ok' } | null>(null)
  const lastAutoFetched = useRef('')

  const showToast = (msg: string, kind: 'error' | 'ok' = 'error') => {
    setToast({ msg, kind })
    setTimeout(() => setToast(null), 4000)
  }

  const handleFetch = async (rawValue?: string) => {
    const q = (rawValue ?? input).trim()
    if (!q) {
      setError('Paste a YouTube link or enter a song name.')
      return
    }

    setLoading(true)
    setError(null)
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
      setError((e as Error)?.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  // Auto-fetch when a YouTube link is pasted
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
        setError(null)
        if (YT_REGEX.test(text.trim())) {
          lastAutoFetched.current = text.trim()
          handleFetch(text.trim())
        }
      }
    } catch {
      setError('Clipboard access blocked. Paste manually in the box.')
    }
  }

  const clearInput = () => {
    setInput('')
    setError(null)
    lastAutoFetched.current = ''
  }

  const selectSearchItem = (item: SearchItem) => {
    setInput(item.url)
    lastAutoFetched.current = item.url
    setResults([])
    handleFetch(item.url)
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0c080b] text-white selection:bg-rose-500 selection:text-white">
      {/* Subtle warm dark grid & glow like original */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(225,29,72,0.18),transparent_45%),radial-gradient(circle_at_80%_20%,rgba(249,115,22,0.10),transparent_40%)]" />
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Top Header with Sahil's Branding */}
      <header className="relative z-10 border-b border-white/10 bg-[#0c080b]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 shadow-lg shadow-rose-600/30">
              <Download className="h-4 w-4 text-white" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-white">YTPull</p>
              <p className="text-[10px] font-medium text-rose-400">by Sahil Pathak</p>
            </div>
          </div>

          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-300">
            Free · No ads
          </span>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-2xl flex-1 px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
        {/* Heading */}
        <div className="text-center">
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-6xl">
            Search a song.
            <br />
            <span className="bg-gradient-to-r from-rose-400 via-rose-500 to-pink-500 bg-clip-text text-transparent">
              Or paste a link.
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
            Type any song name to search YouTube or paste a video link — YTPull finds and
            downloads MP3 audio &amp; HD video in full speed.
          </p>
        </div>

        {/* Main Search / Paste Card */}
        <div className="mt-8 rounded-3xl border border-white/10 bg-[#151013]/85 p-3 shadow-2xl shadow-black/60 backdrop-blur-xl sm:p-4">
          <div className="relative flex items-center rounded-2xl border border-white/10 bg-[#0d090b]/90 px-3.5 py-3 focus-within:border-rose-500/60">
            <Play className="mr-3 h-5 w-5 shrink-0 fill-rose-500 text-rose-500" />
            <input
              type="text"
              value={input}
              onChange={e => {
                setInput(e.target.value)
                if (error) setError(null)
              }}
              onKeyDown={e => e.key === 'Enter' && handleFetch()}
              placeholder="Search song name or paste YouTube link"
              className="w-full bg-transparent text-sm text-white placeholder-zinc-500 outline-none sm:text-base"
            />
            {input && (
              <button
                type="button"
                onClick={clearInput}
                aria-label="Clear"
                className="ml-2 rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handlePaste}
              className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.08] hover:text-white"
            >
              <Clipboard className="h-4 w-4" />
              Paste
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => handleFetch()}
              className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-600/30 transition hover:brightness-110 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Fetching…
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Search / Fetch
                </>
              )}
            </button>
          </div>
        </div>

        {/* Inline Error Box */}
        {error && (
          <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-950/50 px-4 py-3 text-sm text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Feature Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5 text-amber-400" />
            Search any song
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Film className="h-3.5 w-3.5 text-amber-400" />
            MP4 up to 4K
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Music2 className="h-3.5 w-3.5 text-amber-400" />
            MP3 audio
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            No ads, no signup
          </span>
        </div>

        {/* Toast Message */}
        {toast && (
          <div
            className={`mt-5 flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm ${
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

        {/* Result Card */}
        {info && <ResultCard info={info} onToast={showToast} />}

        {/* Search Results */}
        {results.length > 0 && (
          <div className="mt-7 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Search Results
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {results.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSearchItem(item)}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#151013]/85 p-2.5 text-left transition hover:border-rose-500/40 hover:bg-white/[0.06]"
                >
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="h-16 w-28 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-semibold text-white sm:text-sm">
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
      </main>

      {/* Footer with Sahil's Name */}
      <footer className="relative z-10 border-t border-white/5 py-5 text-center text-xs text-zinc-500">
        Created by <span className="font-semibold text-rose-400">Sahil Pathak</span> · YTPull
      </footer>
    </div>
  )
}
