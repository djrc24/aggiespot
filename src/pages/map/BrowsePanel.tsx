import { Footprints } from 'lucide-react'
import { hrefFor, type Params } from '@/app/router'
import { useSavedLots } from '@/app/savedLots'
import { levelLabel, OpenBar } from '@/components/availability'
import { formatCount } from '@/domain/format'
import { PERMITS, type PermitId } from '@/domain/permits'
import type { Place } from '@/domain/types'
import type { Totals } from '@/store/parkingState'
import type { LotRow, SearchResult } from '@/store/queries'
import { SearchBox } from './SearchBox'

interface BrowsePanelProps {
  totals: Totals
  rows: LotRow[]
  to?: Place
  permit: PermitId
  accessible: boolean
  hour: number
  hrefParams: Params
  onPick(result: SearchResult): void
  onClearDestination(): void
  onFilter(change: Params): void
}

export function BrowsePanel({ totals, rows, to, permit, accessible, hour, hrefParams, onPick, onClearDestination, onFilter }: BrowsePanelProps) {
  const { saved } = useSavedLots()
  const favorites = rows.filter((r) => saved.includes(r.lot.id))
  // Without a destination the driver's own lots lead. With one, distance decides.
  const list = to ? rows : [...favorites, ...rows.filter((r) => !favorites.includes(r))]

  return (
    <div className="px-5 pb-8">
      <p className="mt-1.5 text-base text-body">
        <b className="font-extrabold text-ink tabular-nums">{formatCount(totals.available)}</b>
        {' '}of {formatCount(totals.total)} spaces are open right now.
      </p>

      <div className="mt-4">
        <SearchBox key={to?.slug ?? ''} initial={to?.name ?? ''} onPick={onPick} onClear={to && onClearDestination} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <select
          aria-label="Permit"
          value={permit}
          onChange={(e) => onFilter({ permit: e.target.value === 'any' ? '' : e.target.value })}
          className="h-10 min-w-0 flex-1 rounded-md border border-[#b9c3cd] bg-white px-2.5 pt-0.5 text-base text-ink sm:text-[15px]"
        >
          {PERMITS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <label className="flex h-10 cursor-pointer items-center gap-2 text-[15px] font-medium text-body">
          <input
            type="checkbox"
            checked={accessible}
            onChange={(e) => onFilter({ accessible: e.target.checked ? '1' : '' })}
            className="size-[18px] accent-aggie"
          />
          <span className="pt-0.5">Accessible spaces</span>
        </label>
      </div>

      <h2 className="mt-6 text-[15px] font-bold text-ink">
        {rows.length === 0 ? 'No lots fit right now' : to ? `Closest to ${to.name}` : 'Lots with the most room'}
      </h2>
      {rows.length === 0 ? (
        <div className="mt-1 text-[15px] leading-relaxed text-body">
          <p>{permit === 'evening' ? 'Evening permits start working at 3 pm.' : 'No lot matches both of these filters.'}</p>
          <button type="button" onClick={() => onFilter({ permit: '', accessible: '' })} className="mt-2 font-semibold text-aggie hover:underline">
            Clear filters
          </button>
        </div>
      ) : (
        <ul aria-label="Lots" className="mt-1 divide-y divide-line">
          {list.map((row) => (
            <LotItem key={row.lot.id} row={row} accessible={accessible} saved={favorites.includes(row)} href={hrefFor('map', { ...hrefParams, lot: row.lot.id })} />
          ))}
        </ul>
      )}
      {permit === 'parkride' && hour >= 7 && hour < 15 && (
        <p className="mt-3 text-sm leading-relaxed text-muted">From 3 pm to 7 am this permit also works in main campus surface lots.</p>
      )}
      {(permit === 'surface' || permit === 'evening') && rows.length > 0 && (
        <p className="mt-3 text-sm leading-relaxed text-muted">Some rows are set aside for employees or reserved permits. Signs in the lot have the final word.</p>
      )}
    </div>
  )
}

function LotItem({ row: { lot, open, total, walk }, accessible, saved, href }: { row: LotRow; accessible: boolean; saved: boolean; href: string }) {
  return (
    <li>
      <a href={href} className="-mx-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 rounded-lg px-3 py-3 transition-colors hover:bg-ground">
        <span className="truncate text-base leading-snug font-bold text-ink">
          {lot.name}
          {saved && <span className="ml-2 rounded bg-aggie/9 px-1.5 pt-0.5 text-xs font-semibold text-aggie">Saved</span>}
        </span>
        <span className="text-right text-base leading-snug font-bold tabular-nums">{open ? `${open} open` : 'Full'}</span>
        <span className="truncate text-sm text-muted">{lot.place}</span>
        <span className="text-right text-sm text-muted">
          {walk ? (
            <span className="inline-flex items-center gap-1"><Footprints className="size-3.5" aria-hidden />{walk} min walk</span>
          ) : accessible ? `of ${total} accessible` : levelLabel(open, total)}
        </span>
        <OpenBar open={open} total={total} className="col-span-2 mt-2" />
      </a>
    </li>
  )
}
