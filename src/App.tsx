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

export default function App() {
  const [url, setUrl] = useState(() => {
    // support shareable links: /?url=https://youtu.be/xxxx
    const fromQuery = new URLSearchParams(window.location.search).get('url')
    return fromQuery || ''
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<VideoInfo | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState<ToastState>(null)

  const lastId = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const resultRef = useRef<HTMLDivElement | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  /* signature in the console, because why not */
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

  const runFetch = useCallback(
    async (raw: string) => {
      const id = parseYouTubeId(raw)
      if (!id) {
        setError('That does not look like a YouTube link. Try youtube.com/watch?v=… or youtu.be/…')
        setInfo(null)
        return
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setLoading(true)
      setError(null)
      try {
        const data = await fetchInfo(raw, controller.signal)
        setInfo(data)
        window.setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 120)
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        setInfo(null)
        setError((e as Error).message || 'Could not reach the download server.')
      } finally {
        setLoading(false)
      }
    },
    []
  )

  /* paste a link → video loads by itself, no button needed */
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
