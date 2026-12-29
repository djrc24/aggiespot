import { ArrowDown, ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useParking } from '@/app/StoreProvider'
import { hrefFor } from '@/app/router'
import { STATUS_LABEL, StatusMark } from '@/components/status'
import { lotOf } from '@/domain/campus'
import { DETECTION_THRESHOLD_UT, deviationOf } from '@/domain/detection'
import { formatChange, formatField, formatTime } from '@/domain/format'
import { spaceState } from '@/store/parkingState'

/** Follows the most recent arrival or departure through the system, using live data. */
export function ReadingPath() {
  const latest = useParking((s) => s.activity.find((a) => a.kind === 'occupied' || a.kind === 'available'))
  const state = useParking((s) => spaceState(s, latest?.spaceId))
  const lotTotals = useParking((s) => s.lotTotals)
  if (!latest || !state) return null

  const { space, status, fieldUt } = state
  const change = deviationOf(fieldUt, space.baselineUt)
  const over = Math.abs(change) >= DETECTION_THRESHOLD_UT
  const steps: { title: string; body: ReactNode }[] = [
    { title: 'The sensor reads', body: <><b>{space.sensorId}</b> measured <b>{formatField(fieldUt)}</b> at {formatTime(state.updatedAt)}.</> },
    { title: 'The reading is compared', body: <>That is <b>{formatChange(change)}</b> from baseline, {over ? 'past' : 'under'} the {DETECTION_THRESHOLD_UT} µT threshold.</> },
    { title: 'The space is updated', body: <span className="flex items-center gap-2"><StatusMark kind={status} /><span>Space <b>{space.id}</b>: {STATUS_LABEL[status].toLowerCase()}</span></span> },
    { title: 'Drivers see the count', body: <><b>{lotOf(space.lotId).name}</b> now shows <b>{lotTotals[space.lotId].available} open</b>.</> },
  ]

  return (
    <div>
      <ol className="grid gap-y-3 md:grid-cols-4 md:gap-x-10">
        {steps.map(({ title, body }, i) => (
          <li key={title} className="relative border-t-3 border-aggie pt-3">
            <h3 className="text-base font-bold">{title}</h3>
            <div key={latest.id} className="mt-1 animate-tick text-[15px] leading-relaxed text-body [&_b]:text-ink">{body}</div>
            {i < steps.length - 1 && (
              <>
                <ArrowRight className="absolute top-3.5 -right-8 hidden size-5 text-offline md:block" aria-hidden />
                <ArrowDown className="mt-2 size-5 text-offline md:hidden" aria-hidden />
              </>
            )}
          </li>
        ))}
      </ol>
      <a href={hrefFor('map', { space: space.id })} className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-semibold text-aggie hover:underline">
        See Space {space.id} on the map <ArrowRight className="size-4" aria-hidden />
      </a>
    </div>
  )
}
