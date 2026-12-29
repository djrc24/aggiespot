import { LOTS, PLACES, isLotId, lotOf, spaceById, spaceBySensor } from '@/domain/campus'
import { walkMinutes } from '@/domain/geo'
import { permitCovers, type PermitId } from '@/domain/permits'
import type { Lot, LotId, Place, Point, Space } from '@/domain/types'
import type { ParkingState, SpaceState, Totals } from './parkingState'

/* ---- Finding a parking spot -------------------------------------------- */

/** Lots 50 and 51 are listed together. */
const lotIdFor = (text: string): LotId | undefined => {
  const id = text.toUpperCase() === '51' ? '50' : text.toUpperCase()
  return isLotId(id) ? id : undefined
}

/** Finds a space from what someone would type: "22-014", "lot 22 space 14", "deck 214" or "AGS-0515". */
export function findSpace(query: string): Space | undefined {
  const sensor = /^AGS[\s-]*0*(\d{1,4})$/i.exec(query.trim())
  if (sensor) return spaceBySensor(`AGS-${sensor[1].padStart(4, '0')}`)
  const match = /^(?:lot\s*)?(deck|a?\d{1,2})[\s-]+(?:space\s*)?#?0*(\d{1,3})$/i.exec(query.trim())
  const lotId = match && lotIdFor(match[1])
  return lotId ? spaceById(`${lotId}-${match[2].padStart(3, '0')}`) : undefined
}

export type SearchResult =
  | { kind: 'place'; label: string; detail: string; place: Place }
  | { kind: 'lot'; label: string; detail: string; lot: Lot }
  | { kind: 'space'; label: string; detail: string; space: Space }

const MAX_RESULTS = 8

const placeResult = (place: Place): SearchResult => ({ kind: 'place', label: place.name, detail: 'Building', place })
const lotResult = (lot: Lot): SearchResult => ({ kind: 'lot', label: lot.name, detail: lot.place, lot })

/** How well a name matches: 0 is best, undefined is no match. */
function matchRank(text: string, names: string[]): number | undefined {
  const ranks = names.flatMap((name) => {
    const lower = name.toLowerCase()
    if (lower === text) return [0]
    if (lower.startsWith(text)) return [1]
    return lower.split(/[\s.&-]+/).some((word) => word.startsWith(text)) ? [2] : lower.includes(text) && text.length > 2 ? [3] : []
  })
  return ranks.length ? Math.min(...ranks) : undefined
}

/** Buildings, lots and spaces that match a search, best first. */
export function searchCampus(query: string): SearchResult[] {
  const text = query.trim().toLowerCase()
  if (!text) return []
  const space = findSpace(query)
  if (space) return [{ kind: 'space', label: `Space ${space.id}`, detail: lotOf(space.lotId).place, space }]

  const lotId = lotIdFor(text.replace(/^lots?\s*/, ''))
  const found: { rank: number; result: SearchResult }[] = lotId ? [{ rank: -1, result: lotResult(lotOf(lotId)) }] : []
  for (const place of PLACES) {
    const rank = matchRank(text, [place.name, ...place.aliases])
    if (rank !== undefined) found.push({ rank, result: placeResult(place) })
  }
  for (const lot of LOTS) {
    if (lot.id === lotId) continue
    const rank = matchRank(text, [lot.name])
    if (rank !== undefined) found.push({ rank: rank + 0.5, result: lotResult(lot) })
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, MAX_RESULTS).map((f) => f.result)
}

export interface LotRow {
  lot: Lot
  open: number
  /** Spaces the count is out of. */
  total: number
  /** Minutes on foot to the destination, if there is one. */
  walk?: number
}

export interface LotOptions {
  to?: Place
  permit: PermitId
  /** Count only accessible spaces. */
  accessible: boolean
  /** Hour of the day, 0 to 23. Some permits only work after 3 pm. */
  hour: number
}

/** The lots a driver can use, best first: shortest walk with a destination, most open spaces without one. */
export function rankLots(state: ParkingState, { to, permit, accessible, hour }: LotOptions): LotRow[] {
  return LOTS.filter((lot) => permitCovers(permit, lot, hour) && (!accessible || lot.accessible > 0))
    .map((lot): LotRow => {
      const spaces = accessible ? state.lots[lot.id].filter((s) => s.space.accessible) : undefined
      return {
        lot,
        open: spaces ? spaces.filter((s) => s.status === 'available').length : state.lotTotals[lot.id].available,
        total: spaces ? spaces.length : lot.capacity,
        walk: to && walkMinutes(lot.center, to),
      }
    })
    .sort((a, b) => Number(a.open === 0) - Number(b.open === 0) || (a.walk ?? 0) - (b.walk ?? 0) || b.open - a.open)
}

export type AvailabilityLevel = 'plenty' | 'filling' | 'few' | 'full'

/** How a driver should read a lot at a glance. */
export function availabilityLevel(open: number, total: number): AvailabilityLevel {
  if (open === 0) return 'full'
  const share = open / total
  return share >= 0.25 && open >= 5 ? 'plenty' : share >= 0.1 ? 'filling' : 'few'
}

/** The best open space in a lot: closest to the destination, or to the lot's building without one. */
export function closestOpenSpace(spaces: SpaceState[], { to, accessible = false }: { to?: Point; accessible?: boolean } = {}): SpaceState | undefined {
  const cost = ({ space }: SpaceState) => (to ? Math.hypot(space.x - to.x, space.y - to.y) + (space.level - 1) * 90 : space.distance)
  return spaces
    .filter((s) => s.status === 'available' && s.space.accessible === accessible)
    .reduce<SpaceState | undefined>((best, s) => (best && cost(best) <= cost(s) ? best : s), undefined)
}

/* ---- Sensor monitoring ------------------------------------------------- */

export type SensorStatusFilter = 'all' | 'online' | 'offline' | 'vehicle' | 'clear'

export interface SensorFilter {
  status: SensorStatusFilter
  lot: LotId | 'all'
  query: string
}

const matchesStatus: Record<SensorStatusFilter, (s: SpaceState) => boolean> = {
  all: () => true,
  online: (s) => s.status !== 'offline',
  offline: (s) => s.status === 'offline',
  vehicle: (s) => s.status === 'occupied',
  clear: (s) => s.status === 'available',
}

export function filterSensors(sensors: SpaceState[], { status, lot, query }: SensorFilter): SpaceState[] {
  const text = query.trim().toLowerCase()
  const exact = findSpace(query)
  return sensors.filter((s) => {
    if (!matchesStatus[status](s) || (lot !== 'all' && s.space.lotId !== lot)) return false
    if (!text) return true
    if (exact) return s.space === exact
    return [s.space.id, s.space.sensorId, lotOf(s.space.lotId).name, lotOf(s.space.lotId).place].some((v) => v.toLowerCase().includes(text))
  })
}

export type HealthLevel = 'healthy' | 'degraded' | 'critical'

export function systemHealth({ total, offline }: Pick<Totals, 'total' | 'offline'>): { level: HealthLevel; onlineShare: number } {
  const onlineShare = total ? (total - offline) / total : 0
  return { level: onlineShare >= 0.96 ? 'healthy' : onlineShare >= 0.9 ? 'degraded' : 'critical', onlineShare }
}
