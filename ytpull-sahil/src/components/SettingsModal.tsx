import { useEffect, useState } from 'react'
import { X, Loader2, CheckCircle2, AlertCircle, Server, RotateCcw } from 'lucide-react'
import { getApiBase, isDefaultApi, setApiBase } from '../lib/api'

type Props = {
  open: boolean
  onClose: () => void
  onSaved: () => void
}

export function SettingsModal({ open, onClose, onSaved }: Props) {
  const [value, setValue] = useState(getApiBase())
  const [state, setState] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (open) {
      setValue(getApiBase())
      setState('idle')
      setMsg('')
    }
  }, [open])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  async function test() {
    setState('testing')
    setMsg('')
    const base = value.trim().replace(/\/+$/, '')
    try {
      const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(6000) })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.ok) {
        setState('ok')
        setMsg(`Connected · ${data.service || 'api'} is alive`)
      } else {
        setState('fail')
        setMsg(`Reached the address but it did not answer like YTPull API (${res.status})`)
      }
    } catch {
      setState('fail')
      setMsg('Could not reach that address. Check the URL, and that the server is running.')
    }
  }

  function save() {
    setApiBase(value)
    onSaved()
    onClose()
  }

  function reset() {
    setApiBase('')
    setValue(getApiBase())
    setState('idle')
    setMsg('')
    onSaved()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
      <div
        className="glass-card w-full max-w-[520px] p-[clamp(1rem,3vw,1.5rem)]"
        role="dialog"
        aria-modal="true"
        aria-label="Server settings"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="fs-subheading inline-flex items-center gap-2 font-title font-semibold text-text-white">
              <Server size={17} className="text-primary-main" /> Download server
            </h3>
            <p className="mt-1 text-[0.8rem] leading-relaxed text-text-2">
              The frontend is static — this is the Node backend that actually downloads the video.
            </p>
          </div>
          <button onClick={onClose} className="btn-ghost !px-2 !py-1.5" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <label className="mb-1.5 block text-[0.72rem] font-bold uppercase tracking-[0.12em] text-text-dark">
          API base URL
        </label>
        <input
          value={value}
          onChange={e => setValue(e.target.value)}
          spellCheck={false}
          className="mono w-full rounded-xl border border-white/[0.09] bg-black/40 px-3 py-2.5 text-[0.85rem] text-text-white outline-none focus:border-primary-main/50"
          placeholder="(empty = same site, recommended)"
        />
        <p className="mt-1.5 text-[0.72rem] text-text-dark">
          Leave it empty and the download route stays on the same domain. Only fill this in if your API lives somewhere else.
        </p>

        {msg && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[0.78rem] ${
              state === 'ok'
                ? 'border-[#4ade80]/25 bg-[#4ade80]/[0.07] text-[#a7f3c8]'
                : 'border-primary-main/25 bg-primary-main/[0.07] text-primary-mist'
            }`}
          >
            {state === 'ok' ? (
              <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
            ) : (
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
            )}
            <span>{msg}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button onClick={save} className="btn-primary flex-1">
            Save
          </button>
          <button onClick={test} disabled={state === 'testing'} className="btn-ghost">
            {state === 'testing' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            Test
          </button>
          {!isDefaultApi() && (
            <button onClick={reset} className="btn-ghost" title="Back to default">
              <RotateCcw size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
