import { ArrowLeft, Bookmark, Footprints, Navigation, X } from 'lucide-react'
import { hrefFor, type Params } from '@/app/router'
import { useSavedLots } from '@/app/savedLots'
import { levelLabel, OpenBar } from '@/components/availability'
import { DRIVER_STATUS, StatusMark } from '@/components/status'
import { PLACES } from '@/domain/campus'
import { formatCount, formatTime } from '@/domain/format'
import { directionsUrl, walkMinutes } from '@/domain/geo'
import type { Lot, Place, Space } from '@/domain/types'
import type { ParkingState, SpaceState } from '@/store/parkingState'
import { closestOpenSpace, type LotRow } from '@/store/queries'

interface LotPanelProps {
  lot: Lot
  state: ParkingState
  selected?: SpaceState
  to?: Place
  rows: LotRow[]
  accessible: boolean
  level: number
  hrefParams: Params
  onLevel(level: number): void
  onSelectSpace(space: Space): void
  onClearSpace(): void
  onBack(): void
}

/** Everything a driver needs about one lot. */
export function LotPanel({ lot, state, selected, to, rows, accessible, level, hrefParams, onLevel, onSelectSpace, onClearSpace, onBack }: LotPanelProps) {
  const { saved, toggle } = useSavedLots()
  const isSaved = saved.includes(lot.id)
  const spaces = state.lots[lot.id]
  const { available, total } = state.lotTotals[lot.id]
  const accessibleOpen = spaces.filter((s) => s.space.accessible && s.status === 'available').length
  const best = closestOpenSpace(spaces, { to, accessible })
  const alternative = best ? undefined : nearestWithRoom(lot, to, rows)

  return (
    <div className="pb-8">
      <div className="flex items-center justify-between gap-3 px-3 pt-3">
        <button type="button" onClick={onBack} className="flex h-10 items-center gap-1.5 rounded-md px-2 text-[15px] font-semibold text-aggie hover:bg-ground">
          <ArrowLeft className="size-[18px]" aria-hidden /> <span className="pt-0.5">All lots</span>
        </button>
        <button
          type="button"
          aria-pressed={isSaved}
          onClick={() => toggle(lot.id)}
          className="flex h-10 items-center gap-1.5 rounded-md px-2 text-[15px] font-semibold text-aggie hover:bg-ground"
        >
          <Bookmark className={`size-[18px] ${isSaved ? 'fill-aggie' : ''}`} aria-hidden /> <span className="pt-0.5">{isSaved ? 'Saved' : 'Save lot'}</span>
        </button>
      </div>

      <div className="px-5">
        <h2 className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.015em]">{lot.name}</h2>
        <p className="text-base text-body">{lot.place}</p>
      </div>

      {selected && <SpaceCard state={selected} deck={lot.levels.length > 1} to={to} onClose={onClearSpace} />}

      <div className="px-5">
        <div role="group" aria-label="Open now" className="mt-5 flex items-end gap-3">
          <span key={available} className="animate-tick text-[64px] leading-[0.82] font-extrabold tracking-[-0.03em] tabular-nums">{available}</span>
          <span className="text-base leading-snug text-body">
            <b className="block text-ink">{levelLabel(available, total)}</b>
            open of {formatCount(total)} spaces
          </span>
        </div>
        <OpenBar open={available} total={total} className="mt-4 h-2" />
        {lot.accessible > 0 && (
          <p className="mt-2.5 text-[15px] text-body">{accessibleOpen} of {lot.accessible} accessible spaces open</p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={!best}
            onClick={() => best && onSelectSpace(best.space)}
            className="h-11 rounded-lg bg-aggie px-3 pt-0.5 text-[15px] font-bold text-white transition-colors hover:bg-aggie-dark disabled:bg-[#dfe4e8] disabled:text-muted"
          >
            Closest open space
          </button>
          <a
            href={directionsUrl(lot.center)}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center justify-center gap-2 rounded-lg border border-aggie px-3 text-[15px] font-bold text-aggie transition-colors hover:bg-aggie/6"
          >
            <Navigation className="size-4" aria-hidden /> <span className="pt-0.5">Directions</span>
          </a>
        </div>
        {alternative && (
          <a href={hrefFor('map', { ...hrefParams, lot: alternative.lot.id })} className="mt-3 block rounded-lg bg-ground px-4 pt-3 pb-2.5 text-[15px] text-body hover:bg-line/70">
            <b className="text-aggie">Try {alternative.lot.name}</b>, {alternative.open} open and {alternative.minutes} min away on foot
          </a>
        )}
      </div>

      {lot.levels.length > 1 && (
        <div role="group" aria-label="Deck level" className="mt-6 px-5">
          <h3 className="text-[15px] font-bold">Level on the map</h3>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {lot.levels.map((n) => {
              const open = spaces.filter((s) => s.space.level === n && s.status === 'available').length
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={n === level}
                  onClick={() => onLevel(n)}
                  className="rounded-lg border border-line px-3 pt-2 pb-1.5 text-left text-[15px] leading-snug text-body transition-colors hover:border-muted aria-pressed:border-aggie aria-pressed:bg-aggie aria-pressed:text-white"
                >
                  <b className="block">Level {n}</b>{open} open
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="mt-7 px-5">
        <h3 className="text-[15px] font-bold">On foot from here</h3>
        <ul className="mt-1 divide-y divide-line text-[15px]">
          {nearby(lot, to).map(({ place, minutes }) => (
            <li key={place.slug} className="flex justify-between gap-4 py-2">
              <span className={place === to ? 'font-bold' : 'text-body'}>{place.name}</span>
              <span className="flex shrink-0 items-center gap-1 text-muted"><Footprints className="size-3.5" aria-hidden />{minutes} min</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 px-5">
        <h3 className="text-[15px] font-bold">Who can park here</h3>
        <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-body marker:text-offline">
          {rulesFor(lot).map((rule) => <li key={rule}>{rule}</li>)}
        </ul>
        <a href={hrefFor('permits')} className="mt-3 inline-block text-[15px] font-semibold text-aggie hover:underline">Permits and rates</a>
      </div>
    </div>
  )
}

function SpaceCard({ state: { space, status, since }, deck, to, onClose }: { state: SpaceState; deck: boolean; to?: Place; onClose(): void }) {
  const details = [
    deck && `Level ${space.level}`,
    space.accessible && 'Accessible, placard required',
    to && `${walkMinutes(space, to)} min walk to ${to.name}`,
  ].filter(Boolean)
  return (
    <section aria-label="Selected space" className="mx-5 mt-3 rounded-lg border-2 border-gold px-4 pt-3.5 pb-3">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg leading-tight font-extrabold">Space {space.id}</h3>
        <button type="button" aria-label="Clear space" onClick={onClose} className="-mt-1.5 -mr-2 grid size-9 place-items-center rounded-md text-muted hover:bg-ground hover:text-ink">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="mt-1 flex items-center gap-2 text-[15px]">
        <StatusMark kind={status} />
        <span className="pt-0.5">{DRIVER_STATUS[status]} since {formatTime(since)}</span>
      </div>
      {details.length > 0 && <p className="mt-2 text-[15px] leading-snug text-body">{details.join(' · ')}</p>}
      <a href={hrefFor('sensors', { q: space.id })} className="mt-2 inline-block text-sm font-semibold text-aggie hover:underline">See this space’s sensor</a>
    </section>
  )
}

/** The places closest to a lot, led by the destination when there is one. */
function nearby(lot: Lot, to?: Place): { place: Place; minutes: number }[] {
  const all = PLACES.filter((p) => p !== to && p.name !== lot.name)
    .map((place) => ({ place, minutes: walkMinutes(lot.center, place), own: lot.near.includes(place.name) }))
    .filter((p) => p.own || p.minutes <= 8)
    .sort((a, b) => Number(b.own) - Number(a.own) || a.minutes - b.minutes)
    .slice(0, to ? 3 : 4)
    .sort((a, b) => a.minutes - b.minutes)
  return to ? [{ place: to, minutes: walkMinutes(lot.center, to) }, ...all] : all
}

/** Where to send a driver when this lot is full. */
function nearestWithRoom(lot: Lot, to: Place | undefined, rows: LotRow[]) {
  return rows
    .filter((r) => r.lot !== lot && r.open > 0)
    .map((r) => ({ ...r, minutes: walkMinutes(r.lot.center, to ?? lot.center) }))
    .sort((a, b) => a.minutes - b.minutes || b.open - a.open)[0]
}

function rulesFor(lot: Lot): string[] {
  const rules: string[] = []
  if (lot.kind === 'deck') rules.push('Parking Deck permits, or anyone paying $1 an hour, up to $6 a day.', 'EV charging stations are in the deck.')
  if (lot.mainCampus) rules.push('Surface permits for students and employees. Evening and Park & Ride permits work here from 3 pm.')
  if (lot.hourly && lot.kind === 'surface') rules.push('Visitors can pay $1 an hour for a metered space with the ParkMobile app.')
  if (lot.parkAndRide) rules.push('Park & Ride permits. A shuttle runs to the Student Center on weekdays, 7 am to 7 pm.')
  if (rules.length === 0) rules.push('Check the signs at the entrance before you park.')
  if (lot.gameDay) rules.push('Must be empty the night before a home football game.')
  return rules
}
