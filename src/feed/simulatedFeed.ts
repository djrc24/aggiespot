import { LOTS, spacesInLot } from '@/domain/campus'
import type { LotId, Space } from '@/domain/types'
import type { FeedListener, FeedMessage, SensorFeed } from './SensorFeed'

/** How long a space is left alone after it changes. */
export const COOLDOWN_MS = 2 * 60_000

/** A few hundred arrivals and departures are due every ten minutes across a campus this size. */
const EVENT_GAP_MS = [1200, 2400] as const
const HISTORY_EVENTS = 40
const HISTORY_GAP_MS = [2000, 9000] as const
/** Enough for every sensor to check in about four times an hour. */
const ROUTINE_READINGS_PER_EVENT = 9
const OUTAGES = { start: 38, min: 22, max: 60 }
const MINUTE = 60_000

/** Typical share of spaces taken: high by classrooms and residence halls, low out by the stadiums. */
const BUSYNESS: Record<LotId, number> = {
  DECK: 0.62, 1: 0.88, 3: 0.8, 4: 0.88, 5: 0.7, 7: 0.84, 9: 0.92, 10: 0.7, 11: 0.8, 12: 0.79, 13: 0.9, 14: 0.74, 15: 0.86,
  16: 0.93, 17: 0.47, 19: 0.72, 20: 0.85, 21: 0.68, 22: 0.93, 23: 0.83, 26: 0.81, 27: 0.44, 29: 0.6, 30: 0.86, 31: 0.77,
  32: 0.82, 33: 0.9, 34: 0.85, 35: 0.52, 36: 0.5, 37: 0.82, 38: 0.64, 39: 0.58, 41: 0.76, 42: 0.87, 43: 0.73, 45: 0.8,
  47: 0.84, 50: 0.69, 65: 0.38, A3: 0.24, A4: 0.42,
}

interface SimulatedSensor {
  space: Space
  parked: boolean
  online: boolean
  /** How far the parked car moves the field, in µT. */
  signature: number
  fieldUt: number
  at: number
  since: number
}

interface SimulatedLot {
  id: LotId
  sensors: SimulatedSensor[]
  /** Where the lot is in its rise and fall of demand. */
  phase: number
}

interface World {
  lots: SimulatedLot[]
  sensors: SimulatedSensor[]
  down: Set<SimulatedSensor>
  /** Order of routine check-ins, and whose turn is next. */
  rounds: SimulatedSensor[]
  next: number
}

interface Options {
  /** Swap in a seeded generator for repeatable runs. */
  random?: () => number
}

/**
 * Stands in for the campus sensor gateway. It keeps a small model of cars coming
 * and going, and reports it as the raw magnetometer readings a sensor would send.
 */
export function createSimulatedFeed({ random = Math.random }: Options = {}): SensorFeed {
  let world: World | null = null
  let startedAt = 0

  const between = ([low, high]: readonly [number, number]) => low + random() * (high - low)
  const round = (value: number) => Math.round(value * 10) / 10

  const carSignature = () => (random() < 0.8 ? 1 : -1) * between([13, 34])
  const measure = (s: SimulatedSensor) =>
    round(s.space.baselineUt + (s.parked ? s.signature : 0) + between([-1.2, 1.2]))

  const anyOf = <T,>(items: T[]): T => items[Math.floor(random() * items.length)]

  function pick<T>(items: T[], weight: (item: T) => number): T | undefined {
    const weights = items.map(weight)
    let roll = random() * weights.reduce((a, b) => a + b, 0)
    for (let i = 0; i < items.length; i++) if ((roll -= weights[i]) <= 0) return items[i]
    return items.at(-1)
  }

  /** Drivers want the short walk, and most can't use accessible spaces. */
  const appeal = (space: Space) => ((1 - space.farness) ** 2 + 0.06) * (space.accessible ? 0.12 : 1)

  function populate(now: number): World {
    const lots = LOTS.map(({ id }) => {
      const spaces = spacesInLot(id)
      const ranked = spaces
        .map((space) => ({ space, order: space.farness + random() * 0.75 + (space.accessible ? 0.9 : 0) }))
        .sort((a, b) => a.order - b.order)
      const taken = new Set(ranked.slice(0, Math.round(spaces.length * BUSYNESS[id])).map((r) => r.space.id))
      const sensors = spaces.map((space): SimulatedSensor => {
        const parked = taken.has(space.id)
        const at = now - Math.round(random() * 9 * MINUTE)
        const sensor = { space, parked, online: true, signature: carSignature(), fieldUt: 0, at, since: 0 }
        sensor.since = Math.round(at - (parked ? between([4, 210]) : between([1, 70])) * MINUTE)
        sensor.fieldUt = measure(sensor)
        return sensor
      })
      // Every lot has its own daily rhythm.
      return { id, sensors, phase: random() * 2 * Math.PI }
    })
    const sensors = lots.flatMap((lot) => lot.sensors)
    const down = new Set<SimulatedSensor>()
    while (down.size < OUTAGES.start) {
      const sensor = anyOf(sensors)
      sensor.online = false
      sensor.at = sensor.since = Math.round(now - between([6, 95]) * MINUTE)
      down.add(sensor)
    }
    // Longest-quiet first, so routine check-ins can simply work through the list in a circle.
    return { lots, sensors, down, rounds: [...sensors].sort((a, b) => a.at - b.at), next: 0 }
  }

  const rested = (s: SimulatedSensor, at: number) => at - s.since >= COOLDOWN_MS

  /** Demand rises and falls slowly, and each lot is on its own cycle. */
  const targetShare = ({ id, phase }: SimulatedLot, at: number) =>
    Math.min(0.96, BUSYNESS[id] + 0.06 * Math.sin(((at - startedAt) / (55 * MINUTE)) * 2 * Math.PI + phase))

  function report(s: SimulatedSensor, at: number): FeedMessage {
    s.fieldUt = measure(s)
    s.at = at
    return { type: 'reading', sensorId: s.space.sensorId, fieldUt: s.fieldUt, at }
  }

  function traffic({ lots }: World, at: number): FeedMessage | undefined {
    const lot = pick(lots, (l) => l.sensors.length)!
    const local = lot.sensors.filter((s) => s.online)
    const share = local.filter((s) => s.parked).length / local.length
    const arriving = random() < (share < targetShare(lot, at) ? 0.8 : 0.2)
    const candidates = local.filter((s) => s.parked !== arriving && rested(s, at))
    if (candidates.length === 0) return undefined
    // Cars that have been parked longest are the likeliest to leave.
    const sensor = pick(candidates, (s) => (arriving ? appeal(s.space) : at - s.since))!
    sensor.parked = arriving
    if (arriving) sensor.signature = carSignature()
    sensor.since = at
    return report(sensor, at)
  }

  function outage({ sensors, down }: World, at: number): FeedMessage | undefined {
    const sensor = anyOf(sensors)
    if (down.size >= OUTAGES.max || !sensor.online || !rested(sensor, at)) return undefined
    sensor.online = false
    sensor.since = at
    down.add(sensor)
    return { type: 'offline', sensorId: sensor.space.sensorId, at }
  }

  function recovery({ down }: World, at: number): FeedMessage | undefined {
    const ready = [...down].filter((s) => rested(s, at))
    if (down.size <= OUTAGES.min || ready.length === 0) return undefined
    const sensor = anyOf(ready)
    sensor.online = true
    sensor.since = at
    down.delete(sensor)
    // The space may have changed hands while the sensor was out of contact.
    if (random() < 0.25) {
      sensor.parked = !sensor.parked
      sensor.signature = carSignature()
    }
    return report(sensor, at)
  }

  /** The next few sensors due to say they are still there. */
  function checkIns(world: World, at: number): FeedMessage[] {
    const due: FeedMessage[] = []
    for (let i = 0; i < ROUTINE_READINGS_PER_EVENT; i++) {
      const sensor = world.rounds[world.next++ % world.rounds.length]
      if (sensor.online && sensor.at < at) due.push(report(sensor, at))
    }
    return due
  }

  /** Changes exactly one space, plus a few routine check-ins. */
  function step(world: World, at: number): FeedMessage[] {
    let event: FeedMessage | undefined
    while (!event) {
      const roll = random()
      event = roll < 0.02 ? outage(world, at) : roll < 0.042 ? recovery(world, at) : traffic(world, at)
    }
    return [event, ...checkIns(world, at)]
  }

  const snapshot = ({ sensors }: World): FeedMessage => ({
    type: 'snapshot',
    sensors: sensors.map((s) => ({ sensorId: s.space.sensorId, fieldUt: s.fieldUt, online: s.online, at: s.at, since: s.since })),
  })

  return {
    connect(listener: FeedListener) {
      if (world) {
        listener([snapshot(world)])
      } else {
        // First connection: start a few minutes back and play forward to now,
        // so the activity feed opens with recent events.
        const gaps = Array.from({ length: HISTORY_EVENTS }, () => Math.round(between(HISTORY_GAP_MS)))
        let at = Date.now() - gaps.reduce((a, b) => a + b, 0)
        startedAt = at
        world = populate(at)
        const opening = [snapshot(world)]
        for (const gap of gaps) {
          opening.push(...step(world, at))
          at += gap
        }
        listener(opening)
      }

      const running = world
      let timer: ReturnType<typeof setTimeout>
      const schedule = () => {
        timer = setTimeout(() => {
          listener(step(running, Date.now()))
          schedule()
        }, between(EVENT_GAP_MS))
      }
      schedule()
      return () => clearTimeout(timer)
    },
  }
}
