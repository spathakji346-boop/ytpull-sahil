import { Link2, MousePointerClick, FolderDown } from 'lucide-react'

const STEPS = [
  {
    icon: Link2,
    n: '01',
    title: 'Paste the link',
    body: 'Copy any YouTube URL — a normal watch link, a Short, or a youtu.be short link. It reads the video the moment you paste.',
  },
  {
    icon: MousePointerClick,
    n: '02',
    title: 'Pick your quality',
    body: 'MP4 from 144p to 4K, or MP3 audio. Whatever the video actually has, you see it — nothing fake offered.',
  },
  {
    icon: FolderDown,
    n: '03',
    title: 'It lands in Downloads',
    body: 'One click, a live progress bar, and the file is on your device. No account, no email, no waiting room.',
  },
]

export function Steps() {
  return (
    <section className="section-wrap relative">
      <div className="container-fluid">
        <div className="mb-[clamp(1.5rem,3vw,2.5rem)] text-center">
          <h2 className="fs-display font-title font-bold">Three steps. That’s the whole app.</h2>
          <p className="fs-body mx-auto mt-3 max-w-[48ch] text-text-2">
            No tutorial needed. If you can copy a link, you can use this.
          </p>
        </div>

        <div className="grid-auto">
          {STEPS.map(s => (
            <div key={s.n} className="relative rounded-2xl border border-white/[0.06] bg-white/[0.015] p-[clamp(1rem,2.5vw,1.4rem)]">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary-main/10 text-primary-light">
                  <s.icon size={17} strokeWidth={2} />
                </span>
                <span className="mono text-[1.6rem] font-semibold leading-none text-white/[0.07]">{s.n}</span>
              </div>
              <h3 className="fs-subheading mb-1 font-title font-semibold text-text-white">{s.title}</h3>
              <p className="text-[0.86rem] leading-relaxed text-text-2">{s.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
