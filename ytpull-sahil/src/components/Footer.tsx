import { Download, Heart, Server, ShieldCheck } from 'lucide-react'
import { GithubIcon } from './GithubIcon'

export function Footer({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <footer className="relative border-t border-white/[0.06] px-[clamp(1rem,4vw,2rem)] pb-8 pt-[clamp(2rem,5vw,3rem)]">
      <div className="container-fluid">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-[36ch]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-main to-primary-light">
                <Download size={17} className="text-white" strokeWidth={2.4} />
              </span>
              <span className="font-title text-[1.05rem] font-bold text-text-white">YTPull</span>
            </div>
            <p className="mt-3 text-[0.82rem] leading-relaxed text-text-dark">
              A clean YouTube downloader. YTPull never hosts any video — files are streamed from
              YouTube straight to you.
            </p>
          </div>

          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <div>
              <p className="mb-2 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-text-dark">Project</p>
              <ul className="space-y-1.5 text-[0.82rem]">
                <li>
                  <a href="https://github.com/sahilpathak" target="_blank" rel="noreferrer" className="link-underline inline-flex items-center gap-1.5 text-text-2 hover:text-text-white">
                    <GithubIcon size={13} /> Source code
                  </a>
                </li>
                <li>
                  <button onClick={onOpenSettings} className="link-underline inline-flex items-center gap-1.5 text-text-2 hover:text-text-white">
                    <Server size={13} /> Server settings
                  </button>
                </li>
                <li>
                  <span className="inline-flex items-center gap-1.5 text-text-2">
                    <ShieldCheck size={13} /> No accounts, no tracking
                  </span>
                </li>
              </ul>
            </div>

            <div>
              <p className="mb-2 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-text-dark">Built with</p>
              <ul className="space-y-1.5 text-[0.82rem] text-text-2">
                <li>React + Vite</li>
                <li>Node + yt-dlp</li>
                <li>ffmpeg</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 border-t border-white/[0.05] pt-5 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="text-[0.8rem] text-text-2">
            <span className="inline-flex items-center gap-1.5">
              <Heart size={12} className="text-primary-main" fill="currentColor" />
              Created by
            </span>{' '}
            <span className="font-title font-bold text-text-white">Sahil Pathak</span>
            <span className="mx-1.5 text-text-dark">·</span>
            <span className="text-text-dark">Developer & Designer</span>
          </p>
          <p className="mono text-[0.72rem] text-text-dark">© {new Date().getFullYear()} YTPull · v1.0.0</p>
        </div>
      </div>
    </footer>
  )
}
