import { describe, expect, test } from 'vitest'
import { SPACES, spaceById } from '@/domain/campus'
import type { FeedMessage } from '@/feed/SensorFeed'
import { ACTIVITY_LIMIT, applyMessages, initialState, spaceState, type ParkingState } from '@/store/parkingState'

/** One message at a time, which is how most of these cases read best. */
const applyMessage = (state: ParkingState, message: FeedMessage) => applyMessages(state, [message])

const T0 = Date.UTC(2026, 8, 14, 16, 0)
const space = spaceById('22-014')!
const EMPTY = space.baselineUt + 0.3
const PARKED = space.baselineUt + 21

/** Every space reporting an empty reading. */
function allEmpty(): ParkingState {
  return applyMessage(initialState(), {
    type: 'snapshot',
    sensors: SPACES.map((s) => ({ sensorId: s.sensorId, fieldUt: s.baselineUt, online: true, at: T0, since: T0 })),
  })
}
const reading = (fieldUt: number, at = T0 + 1000): FeedMessage => ({ type: 'reading', sensorId: space.sensorId, fieldUt, at })
const offline = (at = T0 + 1000): FeedMessage => ({ type: 'offline', sensorId: space.sensorId, at })

/** Recount from the raw spaces, independently of the totals the store keeps. */
function recount(state: ParkingState) {
  const all = Object.values(state.lots).flat()
  const count = (status: string) => all.filter((s) => s.status === status).length
  return { total: all.length, available: count('available'), occupied: count('occupied'), offline: count('offline') }
}

describe('applying sensor messages', () => {
  test('a snapshot sets every space without writing to the activity feed', () => {
    const state = allEmpty()
    expect(state.totals).toMatchObject({ total: SPACES.length, available: SPACES.length, occupied: 0, offline: 0 })
    expect(state.activity).toEqual([])
  })

  test('a reading over the threshold marks the space occupied', () => {
    const state = applyMessage(allEmpty(), reading(PARKED))
    expect(spaceState(state, '22-014')).toMatchObject({
      status: 'occupied',
      fieldUt: PARKED,
      updatedAt: T0 + 1000,
      since: T0 + 1000,
    })
    expect(state.totals.occupied).toBe(1)
    expect(state.lotTotals['22'].occupied).toBe(1)
    expect(state.lotTotals['23'].occupied).toBe(0)
    expect(state.activity[0]).toMatchObject({ kind: 'occupied', spaceId: '22-014', sensorId: space.sensorId, lotId: '22' })
  })

  test('a reading back at baseline frees the space', () => {
    const parked = applyMessage(allEmpty(), reading(PARKED))
    const freed = applyMessage(parked, reading(EMPTY, T0 + 2000))
    expect(spaceState(freed, '22-014')?.status).toBe('available')
    expect(freed.activity.map((a) => a.kind)).toEqual(['available', 'occupied'])
  })

  test('a routine reading updates the timestamp but adds no activity', () => {
    const state = applyMessage(allEmpty(), reading(EMPTY, T0 + 5000))
    expect(spaceState(state, '22-014')).toMatchObject({ updatedAt: T0 + 5000, since: T0, status: 'available' })
    expect(state.activity).toEqual([])
  })

  test('an offline sensor keeps its last reading and leaves both counts', () => {
    const parked = applyMessage(allEmpty(), reading(PARKED))
    const state = applyMessage(parked, offline(T0 + 3000))
    expect(spaceState(state, '22-014')).toMatchObject({ status: 'offline', fieldUt: PARKED, updatedAt: T0 + 1000 })
    expect(state.totals).toMatchObject({ occupied: 0, offline: 1, available: SPACES.length - 1 })
    expect(state.activity[0].kind).toBe('offline')
  })

  test('the first reading after an outage logs a reconnection', () => {
    const down = applyMessage(allEmpty(), offline())
    const state = applyMessage(down, reading(PARKED, T0 + 9000))
    expect(spaceState(state, '22-014')?.status).toBe('occupied')
    expect(state.activity[0].kind).toBe('reconnected')
    expect(state.activity).toHaveLength(2)
  })

  test('occupancy leaves offline sensors out of the denominator', () => {
    const [first, second, third] = SPACES
    let state = allEmpty()
    state = applyMessage(state, { type: 'offline', sensorId: first.sensorId, at: T0 })
    state = applyMessage(state, { type: 'reading', sensorId: second.sensorId, fieldUt: second.baselineUt + 20, at: T0 })
    state = applyMessage(state, { type: 'reading', sensorId: third.sensorId, fieldUt: third.baselineUt - 20, at: T0 })
    expect(state.totals.occupancy).toBeCloseTo(2 / (SPACES.length - 1))
  })

  test('messages from unknown sensors change nothing', () => {
    const before = allEmpty()
    expect(applyMessage(before, { type: 'reading', sensorId: 'AGS-99999', fieldUt: 80, at: T0 })).toBe(before)
  })

  test('a change in one lot leaves the other lots untouched', () => {
    const before = allEmpty()
    const after = applyMessage(before, reading(PARKED))
    expect(after.lots['22']).not.toBe(before.lots['22'])
    expect(after.lots['23']).toBe(before.lots['23'])
  })

  test('the activity feed stays capped, newest first', () => {
    let state = allEmpty()
    for (let i = 0; i < ACTIVITY_LIMIT + 10; i++) state = applyMessage(state, reading(i % 2 ? EMPTY : PARKED, T0 + i))
    expect(state.activity).toHaveLength(ACTIVITY_LIMIT)
    expect(state.activity[0].at).toBe(T0 + ACTIVITY_LIMIT + 9)
    expect(new Set(state.activity.map((a) => a.id)).size).toBe(ACTIVITY_LIMIT)
  })

  test('asOf follows the newest message and never moves backwards', () => {
    const later = applyMessage(allEmpty(), reading(EMPTY, T0 + 5000))
    expect(later.asOf).toBe(T0 + 5000)
    expect(applyMessage(later, offline(T0 + 1000)).asOf).toBe(T0 + 5000)
  })

  test('a batch gives the same result as sending its messages one by one', () => {
    const batch = [reading(PARKED), offline(T0 + 2000), reading(EMPTY, T0 + 3000)]
    expect(applyMessages(allEmpty(), batch)).toEqual(batch.reduce(applyMessage, allEmpty()))
    const before = allEmpty()
    expect(applyMessages(before, [])).toBe(before)
  })

  test('totals match a recount after a mixed run', () => {
    let state = allEmpty()
    SPACES.forEach((s, i) => {
      const at = T0 + i
      if (i % 11 === 0) state = applyMessage(state, { type: 'offline', sensorId: s.sensorId, at })
      else if (i % 3) state = applyMessage(state, { type: 'reading', sensorId: s.sensorId, fieldUt: s.baselineUt + 20, at })
    })
    expect(state.totals).toMatchObject(recount(state))
    const summed = Object.values(state.lotTotals).reduce((sum, a) => sum + a.occupied, 0)
    expect(summed).toBe(state.totals.occupied)
  })
})
