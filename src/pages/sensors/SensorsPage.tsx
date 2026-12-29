import { ChevronLeft, ChevronRight, CircleCheck, CircleX, Pause, Play, Search, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useParking, useStore } from '@/app/StoreProvider'
import { navigate, useRoute } from '@/app/router'
import { ActivityFeed } from '@/components/ActivityFeed'
import { Stat } from '@/components/Stat'
import { LOTS, isLotId } from '@/domain/campus'
import { DETECTION_THRESHOLD_UT } from '@/domain/detection'
import { formatCount } from '@/domain/format'
import { filterSensors, systemHealth, type HealthLevel, type SensorFilter, type SensorStatusFilter } from '@/store/queries'
import type { Totals } from '@/store/parkingState'
import { ReadingHistogram } from './ReadingHistogram'
import { SensorTable, sortSensors, type Sort } from './SensorTable'

const FILTERS: { value: SensorStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'vehicle', label: 'Vehicle detected' },
  { value: 'clear', label: 'No vehicle detected' },
]
const PAGE_SIZE = 20
const LOG_SIZE = 14

const HEALTH: Record<HealthLevel, { label: string; Icon: typeof CircleCheck; color: string }> = {
  healthy: { label: 'Healthy', Icon: CircleCheck, color: 'text-[#1f8a50]' },
  degraded: { label: 'Degraded', Icon: TriangleAlert, color: 'text-[#9a6400]' },
  critical: { label: 'Needs attention', Icon: CircleX, color: 'text-occupied' },
}

export function SensorsPage() {
  const lots = useParking((s) => s.lots)
  const totals = useParking((s) => s.totals)
  const activity = useParking((s) => s.activity)
  const { params } = useRoute()
  const [sort, setSort] = useState<Sort>({ key: 'sensor', descending: false })
  const [page, setPage] = useState(0)

  const filter: SensorFilter = {
    status: FILTERS.find((f) => f.value === params.status)?.value ?? 'all',
    lot: isLotId(params.lot) ? params.lot : 'all',
    query: params.q ?? '',
  }
  const setFilter = (change: Partial<SensorFilter>) => {
    const { status, lot, query } = { ...filter, ...change }
    setPage(0)
    navigate('sensors', { status: status === 'all' ? '' : status, lot: lot === 'all' ? '' : lot, q: query }, { replace: true })
  }

  const sensors = useMemo(() => Object.values(lots).flat(), [lots])
  // Counts on the buttons respect the search and lot, so each one says what you'd get.
  const scoped = filterSensors(sensors, { ...filter, status: 'all' })
  const matches = sortSensors(filterSensors(scoped, { ...filter, query: '' }), sort)
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const current = Math.min(page, pageCount - 1)
  const shown = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)

  return (
    <div className="mx-auto max-w-[1400px] px-4 pt-6 pb-10 md:px-6">
      <div className="grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.02em]">Sensor monitoring</h1>
            <LiveControl />
          </div>
          <p className="mt-2 max-w-[60ch] text-base leading-relaxed text-body">
            This is the technical side of AggieSpot. Each of the {formatCount(sensors.length)} spaces has a magnetic sensor that
            measures the field around it in microtesla (µT). When the reading moves {DETECTION_THRESHOLD_UT} µT or more from the
            sensor’s baseline, the space counts as occupied. Nobody updates spaces by hand.
          </p>
          <div className="mt-6 grid grid-cols-[repeat(3,auto)] justify-between gap-4 sm:grid-cols-3">
            <Stat label="Sensors online" value={formatCount(totals.online)} note={<Health totals={totals} />} />
            <Stat label="Vehicles" value={formatCount(totals.occupied)} note="detected now" />
            <Stat label="Offline" value={formatCount(totals.offline)} note="last state unknown" />
          </div>
        </div>
        <ReadingHistogram sensors={sensors} />
      </div>

      <div className="mt-8 grid items-start gap-x-8 gap-y-8 xl:grid-cols-[minmax(0,1fr)_350px]">
      <div className="rounded-lg border border-line bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3 md:p-4">
          <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
            {FILTERS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter.status === value}
                onClick={() => setFilter({ status: value })}
                className="flex h-9 items-center gap-1.5 rounded-md border border-line px-3 pt-0.5 text-[15px] font-medium text-body transition-colors hover:border-muted hover:text-ink aria-pressed:border-aggie aria-pressed:bg-aggie aria-pressed:text-white"
              >
                {label}
                <span className="font-bold tabular-nums">{formatCount(filterSensors(scoped, { status: value, lot: 'all', query: '' }).length)}</span>
              </button>
            ))}
          </div>
          <div className="flex w-full flex-wrap gap-3 sm:flex-nowrap xl:ml-auto xl:w-auto">
            <select
              aria-label="Lot"
              value={filter.lot}
              onChange={(e) => setFilter({ lot: e.target.value })}
              className="h-9 w-full rounded-md border border-[#b9c3cd] bg-white px-2.5 pt-0.5 text-base sm:w-52 sm:text-[15px]"
            >
              <option value="all">All lots</option>
              {LOTS.map((l) => <option key={l.id} value={l.id}>{l.kind === 'deck' ? l.name : `${l.name}, ${l.place}`}</option>)}
            </select>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted" aria-hidden />
              <input
                type="search"
                aria-label="Search sensors"
                placeholder="Sensor or space ID"
                value={filter.query}
                onChange={(e) => setFilter({ query: e.target.value })}
                className="h-9 w-full rounded-md border border-[#b9c3cd] bg-white pt-0.5 pr-3 pl-9 text-base placeholder:text-muted sm:text-[15px]"
              />
            </div>
          </div>
        </div>

        {shown.length > 0 ? (
          <SensorTable sensors={shown} sort={sort} onSort={(next) => { setSort(next); setPage(0) }} />
        ) : (
          <div className="px-4 py-14 text-center">
            <p className="text-base font-semibold">No sensors match these filters.</p>
            <button
              type="button"
              onClick={() => setFilter({ status: 'all', lot: 'all', query: '' })}
              className="mt-2 text-[15px] font-semibold text-aggie hover:underline"
            >
              Clear filters
            </button>
          </div>
        )}

        {matches.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-4 border-t border-line px-4 py-3 text-[15px] text-body">
            <span className="tabular-nums">
              {formatCount(current * PAGE_SIZE + 1)} to {formatCount(Math.min((current + 1) * PAGE_SIZE, matches.length))} of {formatCount(matches.length)}
            </span>
            <div className="flex gap-2">
              <PageButton label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft className="size-5" /></PageButton>
              <PageButton label="Next page" disabled={current === pageCount - 1} onClick={() => setPage(current + 1)}><ChevronRight className="size-5" /></PageButton>
            </div>
          </div>
        )}
      </div>
      <section aria-labelledby="log-heading" className="rounded-lg border border-line bg-white px-5 pt-4 pb-3">
        <h2 id="log-heading" className="mb-1 text-lg font-extrabold tracking-[-0.01em]">Event log</h2>
        <ActivityFeed entries={activity.slice(0, LOG_SIZE)} label="Event log" />
      </section>
      </div>
    </div>
  )
}

function Health({ totals }: { totals: Totals }) {
  const { level, onlineShare } = systemHealth(totals)
  const { label, Icon, color } = HEALTH[level]
  return (
    <span className="flex items-center gap-x-1 whitespace-nowrap">
      <Icon className={`size-4 ${color}`} aria-hidden /> {label}, {(onlineShare * 100).toFixed(1)}%
    </span>
  )
}

/** Holds the whole app still, which helps when you want to study one moment. */
function LiveControl() {
  const store = useStore()
  const live = useParking((s) => s.live)
  const Icon = live ? Pause : Play
  return (
    <button
      type="button"
      onClick={live ? store.pause : store.resume}
      className="flex h-10 items-center gap-2 rounded-md border border-[#b9c3cd] bg-white px-3 text-[15px] font-semibold text-ink transition-colors hover:border-muted"
    >
      <Icon className="size-4" aria-hidden />
      <span className="pt-0.5">{live ? 'Pause' : 'Resume'} live updates</span>
    </button>
  )
}

function PageButton({ label, ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      className="grid size-9 place-items-center rounded-md border border-line text-ink transition-colors hover:border-muted disabled:text-offline/50 disabled:hover:border-line"
      {...props}
    />
  )
}
