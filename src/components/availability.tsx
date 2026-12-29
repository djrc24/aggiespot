import { availabilityLevel, type AvailabilityLevel } from '@/store/queries'

export const LEVEL_LABEL: Record<AvailabilityLevel, string> = {
  plenty: 'Plenty of room',
  filling: 'Filling up',
  few: 'Almost full',
  full: 'Full',
}

/** A small ring that fills with green as a lot empties. */
export function OpenDonut({ open, total, size, inverted = false }: { open: number; total: number; size: number; inverted?: boolean }) {
  const r = 5
  const around = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 14 14" width={size} height={size} className="shrink-0 -rotate-90" aria-hidden>
      <circle cx="7" cy="7" r={r} fill="none" strokeWidth="4" stroke={inverted ? 'rgb(255 255 255 / 0.35)' : '#d5dadf'} />
      <circle
        cx="7" cy="7" r={r} fill="none" strokeWidth="4"
        stroke={inverted ? '#fff' : 'var(--color-available)'}
        strokeDasharray={`${(open / total) * around} ${around}`}
        className="transition-[stroke-dasharray] duration-700"
      />
    </svg>
  )
}

/** How much of a lot is open. */
export function OpenBar({ open, total, className = '' }: { open: number; total: number; className?: string }) {
  return (
    <span className={`block h-1.5 overflow-hidden rounded-full bg-[#dfe4e8] ${className}`} aria-hidden>
      <span
        className="block h-full rounded-full bg-available transition-[width] duration-700"
        style={{ width: open ? `max(4px, ${(open / total) * 100}%)` : 0 }}
      />
    </span>
  )
}

export const levelLabel = (open: number, total: number) => LEVEL_LABEL[availabilityLevel(open, total)]
