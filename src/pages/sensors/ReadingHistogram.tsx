import { useMemo, useState } from 'react'
import { DETECTION_THRESHOLD_UT, deviationOf } from '@/domain/detection'
import type { SpaceState } from '@/store/parkingState'

const BIN_UT = 2
const BINS = 18
const TICKS = [0, 8, 16, 24, 32]
const position = (ut: number) => `${(ut / (BIN_UT * BINS)) * 100}%`

/** Every online sensor, placed by how far it reads from its baseline. */
export function ReadingHistogram({ sensors }: { sensors: SpaceState[] }) {
  const [active, setActive] = useState<number | null>(null)
  const counts = useMemo(() => {
    const bins = Array<number>(BINS).fill(0)
    for (const s of sensors) {
      if (s.status === 'offline') continue
      const change = Math.abs(deviationOf(s.fieldUt, s.space.baselineUt))
      bins[Math.min(Math.floor(change / BIN_UT), BINS - 1)]++
    }
    return bins
  }, [sensors])
  const peak = Math.max(...counts, 1)

  const describe = (i: number) =>
    `${i * BIN_UT} to ${i === BINS - 1 ? 'more than ' : ''}${(i + 1) * BIN_UT} µT: ${counts[i]} ${counts[i] === 1 ? 'sensor' : 'sensors'}`

  return (
    <figure>
      <figcaption className="text-[15px] font-bold">Online sensors by change from baseline</figcaption>
      <div className="relative mt-3 h-32" onPointerLeave={() => setActive(null)}>
        <div className="absolute inset-0 flex items-end border-b border-offline/50">
          {counts.map((count, i) => (
            <div
              key={i}
              role="img"
              aria-label={describe(i)}
              className="flex h-full flex-1 items-end justify-center px-px"
              onPointerEnter={() => setActive(i)}
            >
              <div
                className={`w-full max-w-6 rounded-t transition-[height,opacity] duration-500 ${(i + 1) * BIN_UT <= DETECTION_THRESHOLD_UT ? 'bg-available' : 'bg-occupied'} ${active !== null && active !== i ? 'opacity-45' : ''}`}
                style={{ height: count ? `max(3px, ${(count / peak) * 100}%)` : 0 }}
              />
            </div>
          ))}
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 border-l-[1.5px] border-dashed border-body"
          style={{ left: position(DETECTION_THRESHOLD_UT) }}
        >
          <span className="absolute top-0 left-2 text-sm whitespace-nowrap text-body">Threshold {DETECTION_THRESHOLD_UT} µT</span>
        </div>
        {active !== null && (
          <div
            role="tooltip"
            className="pointer-events-none absolute top-6 z-10 -translate-x-1/2 rounded-md bg-navy px-2.5 pt-1.5 pb-1 text-sm whitespace-nowrap text-white shadow-lg"
            style={{ left: `clamp(80px, ${position((active + 0.5) * BIN_UT)}, calc(100% - 80px))` }}
          >
            {describe(active)}
          </div>
        )}
      </div>
      <div className="relative mt-1.5 h-5 text-[13px] text-muted tabular-nums" aria-hidden>
        {TICKS.map((t) => (
          <span key={t} className={`absolute ${t === 0 ? '' : '-translate-x-1/2'}`} style={{ left: position(t) }}>
            {t}{t === TICKS.at(-1) && ' µT'}
          </span>
        ))}
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-x-5 text-sm text-body">
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-available" aria-hidden />No vehicle detected</li>
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-occupied" aria-hidden />Vehicle detected</li>
      </ul>
    </figure>
  )
}
