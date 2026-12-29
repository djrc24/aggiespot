import { describe, expect, test } from 'vitest'
import { SPACES, lotOf, placeBySlug, spaceById, spacesInLot } from '@/domain/campus'
import { availabilityLevel, closestOpenSpace, filterSensors, findSpace, rankLots, searchCampus, systemHealth } from '@/store/queries'
import { applyMessages, initialState, type ParkingState } from '@/store/parkingState'
import type { FeedMessage } from '@/feed/SensorFeed'

const at = 1000
const empty: ParkingState = applyMessages(initialState(), [
  { type: 'snapshot', sensors: SPACES.map((s) => ({ sensorId: s.sensorId, fieldUt: s.baselineUt, online: true, at, since: at })) },
])
const set = (state: ParkingState, status: 'occupied' | 'offline', ...ids: string[]) =>
  applyMessages(state, ids.map((id): FeedMessage => {
    const s = spaceById(id)!
    return status === 'offline'
      ? { type: 'offline', sensorId: s.sensorId, at }
      : { type: 'reading', sensorId: s.sensorId, fieldUt: s.baselineUt + 20, at }
  }))
const base = set(set(empty, 'occupied', '1-001', '22-002'), 'offline', '1-003')
const all = Object.values(base.lots).flat()
const ids = (list: typeof all) => list.map((s) => s.space.id)

describe('findSpace', () => {
  test.each([
    ['22-014', '22-014'],
    ['22 14', '22-014'],
    ['lot 22 space 14', '22-014'],
    ['a3-12', 'A3-012'],
    ['Deck 214', 'DECK-214'],
    ['51-7', '50-007'],
    ['AGS-0515', '1-001'],
    ['ags515', '1-001'],
  ])('%s finds %s', (query, id) => expect(findSpace(query)?.id).toBe(id))

  test.each(['', '22', 'Z-001', '22-999', 'library'])('"%s" finds nothing', (query) => expect(findSpace(query)).toBeUndefined())
})

describe('searchCampus', () => {
  const labels = (query: string) => searchCampus(query).map((r) => `${r.kind}:${r.label}`)

  test('finds buildings by any word in the name', () => {
    expect(labels('library')[0]).toBe('place:Bluford Library')
    expect(labels('engineering')).toContain('place:Martin Engineering Research and Innovation Complex')
  })
  test('finds buildings by the names students use', () => {
    expect(labels('gcb')[0]).toBe('place:General Classroom Building')
    expect(labels('union')[0]).toBe('place:Student Center')
    expect(labels('the caf')[0]).toBe('place:Williams Dining Hall')
  })
  test('finds lots by number', () => {
    expect(labels('lot 22')[0]).toBe('lot:Lot 22')
    expect(labels('22')[0]).toBe('lot:Lot 22')
    expect(labels('51')[0]).toBe('lot:Lots 50 & 51')
    expect(labels('deck')).toContain('lot:Obermeyer Parking Deck')
  })
  test('finds a space by number', () => expect(labels('22-14')).toEqual(['space:Space 22-014']))
  test('returns nothing for a blank or unknown search', () => {
    expect(searchCampus('  ')).toEqual([])
    expect(searchCampus('hogwarts')).toEqual([])
  })
  test('keeps the list short', () => expect(searchCampus('hall').length).toBeLessThanOrEqual(8))
})

describe('rankLots', () => {
  const options = { permit: 'any', accessible: false, hour: 12 } as const
  const rows = (state: ParkingState, change: Partial<Parameters<typeof rankLots>[1]> = {}) => rankLots(state, { ...options, ...change })

  test('lists every lot, most open first', () => {
    const list = rows(base)
    expect(list).toHaveLength(42)
    expect(list[0].lot.id).toBe('DECK')
    for (let i = 1; i < list.length; i++) expect(list[i - 1].open).toBeGreaterThanOrEqual(list[i].open)
  })

  test('with a destination, the shortest walk comes first', () => {
    const list = rows(base, { to: placeBySlug('bluford-library') })
    expect(list[0].lot.place).toBe('Bluford Library')
    expect(list[0].walk).toBeLessThanOrEqual(list[5].walk!)
  })

  test('a full lot drops below every lot with room', () => {
    const full = set(empty, 'occupied', ...spacesInLot('4').map((s) => s.id))
    const list = rows(full, { to: placeBySlug('bluford-library') })
    expect(list.at(-1)!.lot.id).toBe('4')
    expect(list.at(-1)!.open).toBe(0)
  })

  test('a permit leaves out the lots it does not cover', () => {
    expect(rows(base, { permit: 'visitor' }).map((r) => r.lot.id).sort()).toEqual(['22', '42', 'DECK'])
  })

  test('accessible counts only accessible spaces, and only lots that have them', () => {
    const list = rows(base, { accessible: true })
    const lot22 = list.find((r) => r.lot.id === '22')!
    expect(lot22.open).toBe(spacesInLot('22').filter((s) => s.accessible).length)
    expect(lot22.total).toBe(lot22.open)
    expect(list.every((r) => r.total > 0)).toBe(true)
  })
})

describe('availabilityLevel', () => {
  test.each([
    [40, 100, 'plenty'],
    [12, 100, 'filling'],
    [2, 100, 'few'],
    [3, 6, 'filling'],
    [0, 100, 'full'],
  ] as const)('%i open of %i is %s', (open, total, level) => expect(availabilityLevel(open, total)).toBe(level))
})

describe('filterSensors', () => {
  const none = { status: 'all', lot: 'all', query: '' } as const

  test('all returns every sensor', () => expect(filterSensors(all, none)).toHaveLength(SPACES.length))
  test('offline', () => expect(ids(filterSensors(all, { ...none, status: 'offline' }))).toEqual(['1-003']))
  test('online leaves out offline sensors', () =>
    expect(filterSensors(all, { ...none, status: 'online' })).toHaveLength(SPACES.length - 1))
  test('vehicle detected', () =>
    expect(ids(filterSensors(all, { ...none, status: 'vehicle' })).sort()).toEqual(['1-001', '22-002']))
  test('no vehicle detected leaves out offline sensors', () =>
    expect(filterSensors(all, { ...none, status: 'clear' })).toHaveLength(SPACES.length - 3))
  test('filters combine', () =>
    expect(ids(filterSensors(all, { status: 'vehicle', lot: '22', query: '' }))).toEqual(['22-002']))
  test('search matches a sensor or space id, ignoring case', () => {
    expect(ids(filterSensors(all, { ...none, query: 'ags-0515' }))).toEqual(['1-001'])
    expect(ids(filterSensors(all, { ...none, query: 'a3-002' }))).toEqual(['A3-002'])
  })
  test('search matches a place name', () =>
    expect(filterSensors(all, { ...none, query: 'student center' })).toHaveLength(base.lotTotals['22'].total))
})

describe('closestOpenSpace', () => {
  test('picks the open space nearest the building, leaving accessible ones for those who need them', () => {
    const open = base.lots['22'].filter((s) => s.status === 'available' && !s.space.accessible)
    const found = closestOpenSpace(base.lots['22'])!
    expect(found.space.distance).toBe(Math.min(...open.map((s) => s.space.distance)))
    expect(found.space.accessible).toBe(false)
  })
  test('can look for accessible spaces only', () =>
    expect(closestOpenSpace(base.lots['22'], { accessible: true })?.space.accessible).toBe(true))
  test('returns nothing when the lot is full', () =>
    expect(closestOpenSpace(base.lots['22'].map((s) => ({ ...s, status: 'occupied' as const })))).toBeUndefined())
  test('measures from the destination when there is one', () => {
    const to = placeBySlug('price-hall')!
    const found = closestOpenSpace(base.lots['22'], { to })!
    const walk = (s: { x: number; y: number }) => Math.hypot(s.x - to.x, s.y - to.y)
    const best = Math.min(...base.lots['22'].filter((s) => s.status === 'available' && !s.space.accessible).map((s) => walk(s.space)))
    expect(walk(found.space)).toBeCloseTo(best)
    expect(lotOf(found.space.lotId).id).toBe('22')
  })
})

describe('systemHealth', () => {
  test.each([
    [100, 0, 'healthy'],
    [100, 3, 'healthy'],
    [100, 6, 'degraded'],
    [100, 20, 'critical'],
  ] as const)('%i sensors with %i offline is %s', (total, offline, level) =>
    expect(systemHealth({ total, offline }).level).toBe(level))
})
