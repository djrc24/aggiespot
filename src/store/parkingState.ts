import { LOTS, spaceById, spaceBySensor, spacesInLot } from '@/domain/campus'
import { vehiclePresent } from '@/domain/detection'
import type { LotId, Space, SpaceStatus } from '@/domain/types'
import type { FeedMessage, SensorSnapshot } from '@/feed/SensorFeed'

/** Live state of one space. Status is always worked out from the sensor, never set directly. */
export interface SpaceState {
  space: Space
  status: SpaceStatus
  /** Last raw reading. Kept while the sensor is offline. */
  fieldUt: number
  /** When the last reading arrived. */
  updatedAt: number
  /** When the space entered its current status. */
  since: number
}

export interface Totals {
  total: number
  available: number
  occupied: number
  offline: number
  online: number
  /** Occupied share of the spaces whose sensor is online, 0 to 1. */
  occupancy: number
}

export type ActivityKind = 'occupied' | 'available' | 'offline' | 'reconnected'

export interface Activity {
  id: number
  kind: ActivityKind
  lotId: LotId
  spaceId: string
  sensorId: string
  at: number
}

export interface ParkingState {
  live: boolean
  /** Time of the newest message from any sensor. */
  asOf: number
  lots: Record<LotId, SpaceState[]>
  lotTotals: Record<LotId, Totals>
  totals: Totals
  /** Newest first. */
  activity: Activity[]
}

export const ACTIVITY_LIMIT = 200

function makeTotals(available: number, occupied: number, offline: number): Totals {
  const online = available + occupied
  return { total: online + offline, available, occupied, offline, online, occupancy: online ? occupied / online : 0 }
}

function countLot(spaces: SpaceState[]): Totals {
  const count = { available: 0, occupied: 0, offline: 0 }
  for (const s of spaces) count[s.status]++
  return makeTotals(count.available, count.occupied, count.offline)
}

/** Every number in the app comes from here, so no page can disagree with another. */
function withTotals(state: Omit<ParkingState, 'lotTotals' | 'totals'>, lotTotals: ParkingState['lotTotals']): ParkingState {
  const all = Object.values(lotTotals)
  const sum = (key: 'available' | 'occupied' | 'offline') => all.reduce((n, t) => n + t[key], 0)
  return { ...state, lotTotals, totals: makeTotals(sum('available'), sum('occupied'), sum('offline')) }
}

const mapLots = <T>(fn: (id: LotId) => T) => Object.fromEntries(LOTS.map((l) => [l.id, fn(l.id)])) as Record<LotId, T>

/** Before the first snapshot nothing has reported, so every sensor counts as offline. */
export function initialState(): ParkingState {
  const lots = mapLots((id) =>
    spacesInLot(id).map(
      (space): SpaceState => ({ space, status: 'offline', fieldUt: space.baselineUt, updatedAt: 0, since: 0 }),
    ),
  )
  return withTotals({ live: false, asOf: 0, lots, activity: [] }, mapLots((id) => countLot(lots[id])))
}

const statusFor = (space: Space, fieldUt: number): SpaceStatus =>
  vehiclePresent(fieldUt, space.baselineUt) ? 'occupied' : 'available'

function applySnapshot(state: ParkingState, sensors: SensorSnapshot[]): ParkingState {
  const reported = new Map(sensors.map((s) => [s.sensorId, s]))
  const lots = mapLots((id) =>
    state.lots[id].map((current): SpaceState => {
      const s = reported.get(current.space.sensorId)
      if (!s) return current
      return {
        space: current.space,
        status: s.online ? statusFor(current.space, s.fieldUt) : 'offline',
        fieldUt: s.fieldUt,
        updatedAt: s.at,
        since: s.since,
      }
    }),
  )
  const asOf = sensors.reduce((latest, s) => Math.max(latest, s.at), state.asOf)
  return withTotals({ ...state, asOf, lots }, mapLots((id) => countLot(lots[id])))
}

/** Folds sensor messages into the state. Pure: the same inputs always give the same result. */
export function applyMessages(state: ParkingState, messages: FeedMessage[]): ParkingState {
  return messages.reduce(applyMessage, state)
}

function applyMessage(state: ParkingState, message: FeedMessage): ParkingState {
  if (message.type === 'snapshot') return applySnapshot(state, message.sensors)

  const space = spaceBySensor(message.sensorId)
  if (!space) return state
  const { lotId } = space
  const current = state.lots[lotId][space.number - 1]

  let next: SpaceState
  let kind: ActivityKind | null = null
  if (message.type === 'offline') {
    if (current.status === 'offline') return state
    next = { ...current, status: 'offline', since: message.at }
    kind = 'offline'
  } else {
    const status = statusFor(space, message.fieldUt)
    if (current.status === 'offline') kind = 'reconnected'
    else if (current.status !== status) kind = status
    next = {
      space,
      status,
      fieldUt: message.fieldUt,
      updatedAt: message.at,
      since: status === current.status ? current.since : message.at,
    }
  }

  const lotSpaces = state.lots[lotId].with(space.number - 1, next)
  const lots = { ...state.lots, [lotId]: lotSpaces }
  const asOf = Math.max(state.asOf, message.at)
  if (!kind) return { ...state, asOf, lots }

  const entry: Activity = {
    id: (state.activity[0]?.id ?? 0) + 1,
    kind,
    lotId,
    spaceId: space.id,
    sensorId: space.sensorId,
    at: message.at,
  }
  const activity = [entry, ...state.activity].slice(0, ACTIVITY_LIMIT)
  return withTotals({ ...state, asOf, lots, activity }, { ...state.lotTotals, [lotId]: countLot(lotSpaces) })
}

export function spaceState(state: ParkingState, id: string | null | undefined): SpaceState | undefined {
  const space = id ? spaceById(id) : undefined
  return space && state.lots[space.lotId][space.number - 1]
}
