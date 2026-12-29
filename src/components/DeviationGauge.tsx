import { DETECTION_THRESHOLD_UT, deviationOf } from '@/domain/detection'
import type { SpaceStatus } from '@/domain/types'

const FULL_SCALE_UT = 36
const FILL: Record<SpaceStatus, string> = { available: 'bg-available', occupied: 'bg-occupied', offline: 'bg-offline/50' }

/** How far a reading sits from baseline, with a tick at the detection threshold. */
export function DeviationGauge({ fieldUt, baselineUt, status }: { fieldUt: number; baselineUt: number; status: SpaceStatus }) {
  const share = Math.min(Math.abs(deviationOf(fieldUt, baselineUt)) / FULL_SCALE_UT, 1)
  return (
    <span className="relative block h-2 w-full rounded-full bg-line" aria-hidden>
      <span
        className={`absolute inset-y-0 left-0 min-w-2 rounded-full transition-[width,background-color] duration-700 ${FILL[status]}`}
        style={{ width: `${share * 100}%` }}
      />
      <span
        className="absolute -inset-y-1 w-0.5 bg-ink"
        style={{ left: `${(DETECTION_THRESHOLD_UT / FULL_SCALE_UT) * 100}%` }}
      />
    </span>
  )
}
