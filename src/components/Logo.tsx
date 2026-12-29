/** A parking stall seen from above, with its sensor in the middle. */
export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 28" className="h-7 w-6" aria-hidden>
        <path d="M3 26V3h18v23" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="15" r="4" fill="var(--color-gold)" />
      </svg>
      <span className="pt-0.5 text-[22px] leading-none font-extrabold tracking-[-0.02em]">AggieSpot</span>
    </span>
  )
}
