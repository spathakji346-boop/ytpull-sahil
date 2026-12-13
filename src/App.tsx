import { useCallback, useEffect, useRef, useState } from 'react'
import { Background } from './components/Background'
import { NavBar } from './components/NavBar'
import { Hero } from './components/Hero'
import { ResultCard } from './components/ResultCard'
import { Features } from './components/Features'
import { Steps } from './components/Steps'
import { Faq } from './components/Faq'
import { Footer } from './components/Footer'
import { SettingsModal } from './components/SettingsModal'
import { Toast, type ToastState } from './components/Toast'
import { fetchInfo, parseYouTubeId, type VideoInfo } from './lib/api'

type SearchItem = {
  id: string
  url: string
  title: string
  author: string
  durationLabel: string
  thumbnail: string
}

export default function App() {
  const [url, setUrl] = useState(() => {
    const fromQuery = new URLSearchParams(window.location.search).get('url')
    return fromQuery || ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<VideoInfo | null>(null)
  const [searchResults, setSearchResults] = useState<SearchItem[]>([])
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)

  const lastId = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const resultRef = useRef<HTMLDivElement | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    // eslint-disable-next-line no-console
    console.log(
      '%c YTPull %c Created by Sahil Pathak %c Frontend: React + Vite · Backend: Node + yt-dlp ',
      'background:#ff3d57;color:#fff;font-weight:700;padding:3px 6px;border-radius:4px 0 0 4px',
      'background:#ffb020;color:#1a1200;font-weight:700;padding:3px 6px',
      'background:#15151d;color:#b9b9c6;padding:3px 6px;border-radius:0 4px 4px 0'
    )
  }, [])

  const showToast = useCallback((msg: string, kind: 'ok' | 'error' = 'error') => {
    setToast({ id: Date.now(), msg, kind })
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 4800)
  }, [])

  const runFetch = useCallback(async (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setError('Paste a YouTube link or type a song name to search.')
      setInfo(null)
      setSearchResults([])
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError(null)

    const id = parseYouTubeId(trimmed)

    try {
      if (id) {
        setSearchResults([])
        const data = await fetchInfo(trimmed, controller.signal)
        setInfo(data)
        window.setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 120)
      } else {
        setInfo(null)
        const base = localStorage.getItem('ytpull.apiBase')?.replace(/\/+$/, '') || ''
        const res = await fetch(`${base}/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Search failed.')
        const list: SearchItem[] = data.results || []
        setSearchResults(list)
        if (list.length === 0) {
          setError('No songs found. Try another name.')
        } else {
          window.setTimeout(() => {
            resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }, 120)
        }
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setInfo(null)
      setSearchResults([])
      setError((e as Error).message || 'Could not reach the download server.')
    } finally {
      setLoading(false)
    }
  }, [])

  /* paste a link → video loads automatically */
  useEffect(() => {
    const id = parseYouTubeId(url)
    if (!id) return
    if (id === lastId.current) return
    const timer = window.setTimeout(() => {
      lastId.current = id
      void runFetch(url)
    }, 550)
    return () => window.clearTimeout(timer)
  }, [url, runFetch])

  function handleSubmit() {
    const id = parseYouTubeId(url)
    if (id) lastId.current = id
    void runFetch(url)
  }

  function handlePickSong(songUrl: string) {
    const id = parseYouTubeId(songUrl)
    if (id) lastId.current = id
    setUrl(songUrl)
    void runFetch(songUrl)
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <Background />
      <NavBar onOpenSettings={() => setShowSettings(true)} />

      <main>
        <Hero
          url={url}
          onUrlChange={setUrl}
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
        />

        <div ref={resultRef} className="scroll-mt-24">
          {info && <ResultCard info={info} onToast={showToast} />}

          {!info && searchResults.length > 0 && (
            <section className="mx-auto max-w-4xl px-4 pb-12">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
                  Search Results ({searchResults.length}) — Tap a song to download
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {searchResults.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handlePickSong(item.url)}
                    className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5 text-left transition hover:border-rose-500/50 hover:bg-white/[0.06]"
                  >
                    <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl bg-black">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                      {item.durationLabel && (
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
                          {item.durationLabel}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-white group-hover:text-rose-400">
                        {item.title}
                      </p>
                      <p className="mt-1 truncate text-xs text-zinc-400">{item.author}</p>
                      <span className="mt-1.5 inline-block text-[11px] font-medium text-rose-400">
                        Select & Download →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <Features />
        <Steps />
        <Faq />
      </main>

      <Footer onOpenSettings={() => setShowSettings(true)} />

      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        onSaved={() => {
          lastId.current = null
          showToast('Server address saved', 'ok')
        }}
      />

      <Toast toast={toast} />
    </div>
  )
}
