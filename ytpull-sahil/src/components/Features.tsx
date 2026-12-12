import { Gauge, Film, ShieldCheck, Server, Zap, Layers } from 'lucide-react'
import { motion } from 'framer-motion'
import { Section } from './layout/Section'

const ITEMS = [
  {
    icon: Gauge,
    title: 'Real full speed',
    body: 'Multi-connection streaming straight from YouTube’s CDN. No throttling, no “free user” queue, no 3-part download limit.',
    tint: 'text-primary-main',
    glow: 'bg-primary-main/10',
  },
  {
    icon: Film,
    title: 'Up to 4K + MP3',
    body: 'Pick the exact resolution you want — 144p to 2160p — or rip just the audio as a clean MP3 at 320 kbps.',
    tint: 'text-accent-main',
    glow: 'bg-accent-main/10',
  },
  {
    icon: ShieldCheck,
    title: 'No ads. No popups.',
    body: 'One input, one button. No fake download buttons, no redirect loops, no “install this extension” nonsense.',
    tint: 'text-[#4fd1c5]',
    glow: 'bg-[#4fd1c5]/10',
  },
  {
    icon: Server,
    title: 'Your own backend',
    body: 'The download engine is a tiny Node service you own. Deploy it once, point the site at it, done forever.',
    tint: 'text-[#a78bfa]',
    glow: 'bg-[#a78bfa]/10',
  },
]

export function Features() {
  return (
    <Section as="section" className="relative">
      <div className="mb-[clamp(1.5rem,3vw,2.5rem)] max-w-[46ch]">
        <span className="mb-2 inline-flex items-center gap-1.5 text-[0.72rem] font-bold uppercase tracking-[0.16em] text-primary-main">
          <Zap size={12} strokeWidth={2.6} /> Why YTPull
        </span>
        <h2 className="fs-display font-title font-bold">
          Built to be fast,
          <br className="hidden sm:block" /> not to sell you things.
        </h2>
      </div>

      <div className="grid-auto">
        {ITEMS.map((it, i) => (
          <motion.div
            key={it.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.45, delay: i * 0.06 }}
            className="glass-card group relative overflow-hidden p-[clamp(1rem,2.5vw,1.4rem)]"
          >
            <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl ${it.glow} border border-white/[0.06]`}>
              <it.icon size={18} strokeWidth={2} className={it.tint} />
            </div>
            <h3 className="fs-subheading mb-1.5 font-title font-semibold text-text-white">{it.title}</h3>
            <p className="text-[0.86rem] leading-relaxed text-text-2">{it.body}</p>
            <span className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/[0.03] blur-2xl transition-opacity group-hover:opacity-100" />
          </motion.div>
        ))}
      </div>

      <div className="mt-[clamp(1rem,2.5vw,1.5rem)] flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-3">
        <span className="inline-flex items-center gap-1.5 text-[0.78rem] font-semibold text-text-2">
          <Layers size={14} className="text-primary-main" /> Works with
        </span>
        {['youtube.com/watch', 'youtu.be', '/shorts', '/live', '/embed'].map(t => (
          <code key={t} className="mono text-[0.74rem] text-text-dark">
            {t}
          </code>
        ))}
      </div>
    </Section>
  )
}
