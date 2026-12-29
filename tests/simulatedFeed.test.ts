import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { LOTS, SPACES, spaceBySensor, spacesInLot } from '@/domain/campus'
import { vehiclePresent } from '@/domain/detection'
import type { FeedMessage } from '@/feed/SensorFeed'
import { COOLDOWN_MS, createSimulatedFeed } from '@/feed/simulatedFeed'
import { applyMessages, initialState } from '@/store/parkingState'

/** Small seeded generator so each run is repeatable. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MINUTE = 60_000

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(Date.UTC(2026, 8, 14, 16, 0))
})
afterEach(() => vi.useRealTimers())

/** Connects a feed, runs it, and returns the messages plus the state after each one. */
function run(minutes: number, seed = 7) {
  const feed = createSimulatedFeed({ random: seeded(seed) })
  const messages: FeedMessage[] = []
  let state = initialState()
  const changes: { sensorId: string; at: number; wall: number }[] = []
  const disconnect = feed.connect((batch) => {
    messages.push(...batch)
    for (const message of batch) {
      const before = state.activity[0]
      state = applyMessages(state, [message])
      const entry = state.activity[0]
      if (entry && entry !== before) changes.push({ sensorId: entry.sensorId, at: entry.at, wall: Date.now() })
    }
  })
  const opening = { state, count: messages.length, changes: changes.length }
  vi.advanceTimersByTime(minutes * MINUTE)
  return { feed, messages, changes, opening, disconnect, state: () => state }
}

describe('simulated feed', () => {
  test('opens with a snapshot of every sensor, then recent history', () => {
    const { messages, opening } = run(0)
    expect(messages[0].type).toBe('snapshot')
    expect(messages[0].type === 'snapshot' && messages[0].sensors).toHaveLength(SPACES.length)
    expect(opening.state.activity.length).toBeGreaterThanOrEqual(8)
    const times = opening.state.activity.map((a) => a.at)
    expect(times).toEqual([...times].sort((a, b) => b - a))
    expect(Math.max(...times)).toBeLessThanOrEqual(Date.now())
  })

  test('changes one space every second or two, a believable pace for the whole campus', () => {
    const { changes, opening } = run(10)
    const live = changes.slice(opening.changes)
    const gaps = live.slice(1).map((c, i) => c.wall - live[i].wall)
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(1000)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(2600)
  })

  test('leaves a space alone until its cooldown has passed', () => {
    const { changes } = run(60)
    const last = new Map<string, number>()
    for (const change of changes) {
      const previous = last.get(change.sensorId)
      if (previous !== undefined) expect(change.at - previous).toBeGreaterThanOrEqual(COOLDOWN_MS)
      last.set(change.sensorId, change.at)
    }
    expect(changes.length).toBeGreaterThan(500)
  })

  test('starts with spaces near the building fuller than the far ones', () => {
    const { opening } = run(0)
    for (const lot of LOTS) {
      const ranked = [...spacesInLot(lot.id)].sort((a, b) => a.distance - b.distance)
      if (ranked.length < 40) continue
      const half = Math.floor(ranked.length / 2)
      const status = new Map(opening.state.lots[lot.id].map((s) => [s.space.id, s.status]))
      const taken = (list: typeof ranked) => list.filter((s) => status.get(s.id) === 'occupied').length
      expect(taken(ranked.slice(0, half)), lot.name).toBeGreaterThan(taken(ranked.slice(-half)))
    }
  })

  test('lots differ, from nearly full to mostly open', () => {
    const shares = Object.values(run(0).opening.state.lotTotals).map((t) => t.occupancy)
    expect(Math.max(...shares)).toBeGreaterThan(0.88)
    expect(Math.min(...shares)).toBeLessThan(0.4)
  })

  test('keeps occupancy and outages believable over eight hours', () => {
    const { state } = run(8 * 60)
    for (const lot of LOTS) {
      const totals = state().lotTotals[lot.id]
      if (totals.total < 40) continue
      expect(totals.occupancy, lot.name).toBeGreaterThan(0.1)
      expect(totals.occupancy, lot.name).toBeLessThan(0.99)
    }
    expect(state().totals.offline).toBeGreaterThan(0)
    expect(state().totals.offline).toBeLessThan(SPACES.length * 0.05)
  })

  test('produces all four kinds of event', () => {
    const { state } = run(20)
    expect(new Set(state().activity.map((a) => a.kind))).toEqual(
      new Set(['occupied', 'available', 'offline', 'reconnected']),
    )
  })

  test('every online sensor checks in at least every 20 minutes', () => {
    const { state } = run(60)
    for (const s of Object.values(state().lots).flat())
      if (s.status !== 'offline') expect(Date.now() - s.updatedAt, s.space.id).toBeLessThan(20 * MINUTE)
  })

  test('readings sit well clear of the threshold, as a real magnetometer would', () => {
    const { messages } = run(5)
    for (const message of messages) {
      if (message.type !== 'reading') continue
      const space = spaceBySensor(message.sensorId)!
      const deviation = Math.abs(message.fieldUt - space.baselineUt)
      expect(vehiclePresent(message.fieldUt, space.baselineUt) ? deviation > 9 : deviation < 3).toBe(true)
    }
  })

  test('disconnecting stops messages, and reconnecting picks up where it left off', () => {
    const { feed, messages, disconnect, state } = run(2)
    disconnect()
    const count = messages.length
    vi.advanceTimersByTime(5 * MINUTE)
    expect(messages).toHaveLength(count)

    const before = state()
    let resumed = initialState()
    feed.connect((batch) => (resumed = applyMessages(resumed, batch)))
    expect(resumed.totals).toEqual(before.totals)
    vi.advanceTimersByTime(MINUTE)
    expect(resumed.activity.length).toBeGreaterThan(5)
  })
})
