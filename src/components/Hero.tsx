import { ClipboardPaste, Search, Loader2, AlertCircle, Zap, Film, Music2 } from 'lucide-react'
import { motion } from 'framer-motion'
import { useState } from 'react'

type Props = {
  url: string
  onUrlChange: (v: string) => void
  onSubmit: () => void
  loading: boolean
  error: string | null
}

const CHIPS = [
  { icon: Search, label: 'Search any song' },
  { icon: Film, label: 'MP4 up to 4K' },
  { icon: Music2, label: 'MP3 audio' },
  { icon: Zap, label: 'No ads, no signup' },
]

export function Hero({ url, onUrlChange, onSubmit, loading, error }: Props) {
  const [focused, setFocused] = useState(false)

  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText()
      if (text) onUrlChange(text.trim())
    } catch {
      /* clipboard blocked — user can paste manually */
    }
  }

  return (
    <section id="top" className="relative px-[clamp(1rem,4vw,2rem)] pb-[clamp(1.5rem,4vw,3rem)] pt-[clamp(2rem,7vw,4.5rem)]">
      <div className="container-fluid text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary-main/25 bg-primary-main/[0.08] px-3.5 py-1.5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-primary-mist"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-primary-main pulse-ring" />
          Free YouTube Search &amp; Downloader
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.05 }}
          className="fs-hero mx-auto max-w-[18ch] font-title font-bold text-text-white"
        >
          Search a song.
          <br />
          <span className="bg-gradient-to-r from-primary-main via-primary-light to-accent-main bg-clip-text text-transparent">
            Or paste a link.
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.12 }}
          className="fs-body mx-auto mt-4 max-w-[54ch] text-text-2"
        >
          Type any song name to search YouTube or paste a video link — YTPull finds and
          downloads MP3 audio &amp; HD video in full speed.
        </motion.p>

        {/* input card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.18 }}
          className="mx-auto mt-8 w-full max-w-[720px]"
        >
          <form
            onSubmit={e => {
              e.preventDefault()
              onSubmit()
            }}
            className="relative"
          >
            <div
              className={`glass-card flex flex-col gap-2 p-2 transition-all duration-300 sm:flex-row sm:items-center sm:rounded-2xl ${
                focused ? 'border-primary-main/40 shadow-[0_0_50px_-12px_rgba(255,61,87,0.55)]' : ''
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-primary-main" fill="currentColor" aria-hidden>
                  <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8ZM9.6 15.6V8.4l6.2 3.6-6.2 3.6Z" />
                </svg>
                <input
                  value={url}
                  onChange={e => onUrlChange(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  inputMode="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Search song name or paste YouTube link..."
                  aria-label="Search song name or paste YouTube link"
                  className="w-full min-w-0 bg-transparent py-3 text-[0.92rem] text-text-white outline-none placeholder:text-text-dark/70"
                />
                {url && (
                  <button
                    type="button"
                    onClick={() => onUrlChange('')}
                    className="shrink-0 rounded-md p-1 text-text-dark hover:text-text-white"
                    aria-label="Clear"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="btn-ghost flex-1 !rounded-xl whitespace-nowrap"
                  title="Paste from clipboard"
                >
                  <ClipboardPaste size={15} strokeWidth={2} />
                  <span>Paste</span>
                </button>
                <button type="submit" disabled={loading} className="btn-primary flex-[1.35] !rounded-xl whitespace-nowrap">
                  {loading ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <Search size={17} strokeWidth={2.4} />
                  )}
                  {loading ? 'Searching' : 'Search / Fetch'}
                </button>
              </div>
            </div>
          </form>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-primary-main/25 bg-primary-main/[0.07] px-3.5 py-2.5 text-left text-[0.82rem] text-primary-mist">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {CHIPS.map(c => (
              <span key={c.label} className="inline-flex items-center gap-1.5 text-[0.78rem] font-medium text-text-dark">
                <c.icon size={13} strokeWidth={2} className="text-accent-main/80" />
                {c.label}
              </span>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  )
}
