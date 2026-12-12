import { Settings, Download } from 'lucide-react'
import { GithubIcon } from './GithubIcon'

export function NavBar({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <header className="sticky top-0 z-40 px-[clamp(1rem,4vw,2rem)] py-3">
      <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#0a0a0d]/80 px-3 py-2.5 backdrop-blur-xl sm:px-4">
        <a href="#top" className="flex min-w-0 items-center gap-2.5">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-main to-primary-light shadow-[0_8px_24px_-8px_rgba(255,61,87,0.9)]">
            <Download className="h-4 w-4 text-white" strokeWidth={2.4} size={18} />
          </span>
          <span className="flex min-w-0 flex-col leading-none">
            <span className="font-title text-[1.05rem] font-bold tracking-tight text-text-white">
              YTPull
            </span>
            <span className="mt-0.5 truncate text-[0.68rem] font-medium tracking-wide text-text-dark">
              by Sahil Pathak
            </span>
          </span>
        </a>

        <div className="flex items-center gap-1.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[0.72rem] font-semibold text-text-main sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80] shadow-[0_0_8px_#4ade80]" />
            Free · No ads
          </span>
          <a
            href="https://github.com/sahilpathak"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            className="btn-ghost !px-2.5 !py-2"
          >
            <GithubIcon size={17} />
          </a>
          <button
            onClick={onOpenSettings}
            aria-label="Server settings"
            className="btn-ghost !px-2.5 !py-2"
          >
            <Settings size={17} strokeWidth={1.9} />
          </button>
        </div>
      </div>
    </header>
  )
}
