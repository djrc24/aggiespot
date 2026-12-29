import { ArrowDown, ArrowUp, Search } from 'lucide-react'
import { useState } from 'react'
import { useParking } from '@/app/StoreProvider'
import { hrefFor } from '@/app/router'
import { levelLabel, OpenBar } from '@/components/availability'
import { Stat } from '@/components/Stat'
import { LOTS } from '@/domain/campus'
import { formatCount, formatPercent } from '@/domain/format'
import type { Lot } from '@/domain/types'
import type { Totals } from '@/store/parkingState'

type SortKey = 'lot' | 'open' | 'share'
interface Row {
  lot: Lot
  order: number
  totals: Totals
}

const FILTERS: { label: string; test(lot: Lot): boolean }[] = [
  { label: 'All lots', test: () => true },
  { label: 'Pay by the hour', test: (lot) => lot.hourly },
  { label: 'Park & Ride', test: (lot) => lot.parkAndRide },
]

const SORT: Record<SortKey, (row: Row) => number> = {
  lot: (r) => -r.order,
  open: (r) => r.totals.available,
  share: (r) => r.totals.available / r.totals.total,
}

const tags = (lot: Lot) =>
  [lot.hourly && 'Hourly', lot.parkAndRide && 'Park & Ride', lot.kind === 'deck' && 'Covered', lot.accessible > 0 && 'Accessible'].filter(Boolean).join(', ')

/** Every lot side by side, for drivers who would rather read than look at a map. */
export function LotsPage() {
  const totals = useParking((s) => s.totals)
  const lotTotals = useParking((s) => s.lotTotals)
  const [sort, setSort] = useState<{ key: SortKey; reversed: boolean }>({ key: 'open', reversed: false })
  const [filter, setFilter] = useState(0)
  const [query, setQuery] = useState('')

  const text = query.trim().toLowerCase()
  const all: Row[] = LOTS.map((lot, order) => ({ lot, order, totals: lotTotals[lot.id] }))
  const rows = all
    .filter(({ lot }) => FILTERS[filter].test(lot) && [lot.name, lot.place, ...lot.near].some((v) => v.toLowerCase().includes(text)))
    .sort((a, b) => (SORT[sort.key](b) - SORT[sort.key](a)) * (sort.reversed ? -1 : 1) || a.order - b.order)

  // Tiny lots swing between empty and full, so they don't get to be the headline.
  const sizable = all.filter((r) => r.lot.capacity >= 30)
  const roomiest = sizable.reduce((a, b) => (SORT.open(b) > SORT.open(a) ? b : a))
  const busiest = sizable.reduce((a, b) => (SORT.share(b) < SORT.share(a) ? b : a))

  const header = (key: SortKey, label: string, className = '') => {
    const active = sort.key === key
    const Arrow = sort.reversed ? ArrowUp : ArrowDown
    return (
      <th scope="col" aria-sort={active ? (sort.reversed === (key === 'lot') ? 'descending' : 'ascending') : 'none'} className={`px-4 py-2.5 ${className}`}>
        <button type="button" onClick={() => setSort({ key, reversed: active && !sort.reversed })} className="flex items-center gap-1 font-semibold hover:text-ink">
          {label}
          <Arrow className={`size-3.5 ${active ? '' : 'opacity-0'}`} aria-hidden />
        </button>
      </th>
    )
  }

  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-7 pb-12 md:px-6">
      <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.02em]">All lots</h1>
      <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-4">
        <Stat label="Open now" value={formatCount(totals.available)} note={`of ${formatCount(totals.total)} spaces`} />
        <Stat label="Campus is" value={`${formatPercent(totals.occupancy)} full`} note={`${formatCount(totals.occupied)} spaces taken`} />
        <Stat label="Most room" value={roomiest.lot.kind === 'deck' ? 'The deck' : roomiest.lot.name} note={`${roomiest.totals.available} open`} />
        <Stat label="Hardest to park in" value={busiest.lot.kind === 'deck' ? 'The deck' : busiest.lot.name} note={`${busiest.totals.available} of ${busiest.totals.total} open`} />
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {FILTERS.map(({ label }, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={i === filter}
              onClick={() => setFilter(i)}
              className="h-10 rounded-md border border-[#c9d1d9] bg-white px-3.5 pt-0.5 text-[15px] font-medium text-body transition-colors hover:border-muted hover:text-ink aria-pressed:border-aggie aria-pressed:bg-aggie aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:ml-auto sm:w-72">
          <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted" aria-hidden />
          <input
            type="search"
            aria-label="Search lots"
            placeholder="Building or lot number"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 w-full rounded-md border border-[#b9c3cd] bg-white pt-0.5 pr-3 pl-9 text-base placeholder:text-muted sm:text-[15px]"
          />
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-line bg-white">
        <table className="w-full text-left text-[15px] max-md:block">
          <thead className="border-b border-line text-sm text-muted max-md:sr-only">
            <tr>
              {header('lot', 'Lot')}
              <th scope="col" className="px-4 py-2.5 font-semibold">Where</th>
              {header('open', 'Open spaces')}
              {header('share', 'Room left', 'w-56')}
              <th scope="col" className="px-4 py-2.5 font-semibold max-lg:hidden">Good to know</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line max-md:block">
            {rows.map(({ lot, totals: { available, total } }) => (
              <tr
                key={lot.id}
                className="relative transition-colors hover:bg-aggie/3 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-4 max-md:px-4 max-md:py-3 md:[&>td]:px-4 md:[&>td]:py-3"
              >
                <td>
                  {/* Stretched over the row, so the whole row is the link. */}
                  <a href={hrefFor('map', { lot: lot.id })} className="text-base font-bold text-ink after:absolute after:inset-0 md:whitespace-nowrap">{lot.name}</a>
                </td>
                <td className="text-body max-md:order-3 max-md:text-sm">{lot.place}</td>
                <td className="whitespace-nowrap tabular-nums max-md:order-2 max-md:text-right">
                  <b className="text-base">{available}</b> <span className="text-muted">of {total}</span>
                </td>
                <td className="max-md:order-4 max-md:self-center">
                  <span className="flex items-center gap-3">
                    <OpenBar open={available} total={total} className="w-20 shrink-0 max-md:hidden" />
                    <span className="text-sm whitespace-nowrap text-muted">{levelLabel(available, total)}</span>
                  </span>
                </td>
                <td className="text-sm text-muted max-lg:hidden">{tags(lot)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-12 text-center text-base font-semibold">No lots match “{query.trim()}”.</p>}
      </div>
    </div>
  )
}
