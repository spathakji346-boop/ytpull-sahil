/** Ambient background: soft coral glow + grid + noise. Pure CSS, zero images. */
export function Background() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[#08080b]" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 520px at 50% -8%, rgba(255,61,87,0.17), transparent 70%), radial-gradient(700px 420px at 88% 6%, rgba(255,176,32,0.10), transparent 68%), radial-gradient(600px 500px at 5% 30%, rgba(79,209,197,0.05), transparent 70%)',
        }}
      />
      <div className="grid-bg absolute inset-x-0 top-0 h-[720px]" />
      <div className="animate-float-slow absolute -left-24 top-[28%] h-72 w-72 rounded-full bg-primary-main/10 blur-[110px]" />
      <div className="animate-float-slow absolute -right-16 top-[8%] h-64 w-64 rounded-full bg-accent-main/10 blur-[100px] [animation-delay:2s]" />
    </div>
  )
}
