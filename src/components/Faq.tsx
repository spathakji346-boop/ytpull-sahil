import { ChevronDown } from 'lucide-react'

const QA = [
  {
    q: 'Is this actually free?',
    a: 'The site costs you nothing — no account, no ads, no paywall. The only cost is the small server that does the downloading; a free tier on Render or Railway handles it fine.',
  },
  {
    q: 'Why does the first download feel slower than the second?',
    a: 'YouTube will not let a browser download its files directly, so the server pulls the video first, then hands it to you. After that the file is cached for 2 hours, which is why the same video is instant the second time.',
  },
  {
    q: 'Private, age-restricted or region-locked video fails. Why?',
    a: 'Those need a logged-in session. Drop a cookies.txt file next to the server and pass it with --cookies — the README shows exactly how. Everything public works out of the box.',
  },
  {
    q: 'Does it work on a phone?',
    a: 'Yes. The whole page is built mobile-first, and the file saves straight to your Downloads folder on Android and iOS.',
  },
  {
    q: 'Can I point it to my own server?',
    a: 'Yes — tap the gear icon in the header, paste your backend URL, hit Test and Save. It is stored in your browser, so no rebuild is needed.',
  },
  {
    q: 'Can I use 4K?',
    a: 'Only if YouTube has it and your server has ffmpeg installed (it merges the video and audio tracks). The Dockerfile already includes ffmpeg, so a Docker deploy is 4K-ready.',
  },
]

export function Faq() {
  return (
    <section className="section-wrap relative">
      <div className="container-fluid">
        <div className="grid gap-[clamp(1.2rem,3vw,2.5rem)] md:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
          <div>
            <h2 className="fs-display font-title font-bold">Questions people actually ask</h2>
            <p className="fs-body mt-3 max-w-[34ch] text-text-2">
              Short answers, no support ticket needed.
            </p>
          </div>

          <div className="min-w-0 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.06] bg-white/[0.015]">
            {QA.map(item => (
              <details key={item.q} className="group px-[clamp(0.9rem,2.5vw,1.3rem)] py-3.5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[0.9rem] font-semibold text-text-white marker:hidden">
                  {item.q}
                  <ChevronDown
                    size={16}
                    className="shrink-0 text-text-dark transition-transform duration-300 group-open:rotate-180"
                  />
                </summary>
                <p className="mt-2 pr-6 text-[0.85rem] leading-relaxed text-text-2">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
