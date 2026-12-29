import { describe, expect, test } from 'vitest'
import { LOTS, PLACES, SPACES, isLotId, lotAt, lotOf, placeBySlug, spaceAt, spaceById, spaceBySensor, spacesInLot } from '@/domain/campus'
import { directionsUrl, walkMinutes } from '@/domain/geo'
import type { Space } from '@/domain/types'

/** Every location on A&T's main campus parking map, in the order the app lists them. */
const OFFICIAL = ['DECK', '1', '3', '4', '5', '7', '9', '10', '11', '12', '13', '14', '15', '16', '17', '19', '20', '21', '22', '23',
  '26', '27', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '41', '42', '43', '45', '47', '50', '65', 'A3', 'A4']

/** Pulls each corner toward the middle so stalls that share a painted line don't count as overlapping. */
function shrunk(space: Space, inset: number): [number, number][] {
  return [0, 2, 4, 6].map((i) => {
    const dx = space.corners[i] - space.x
    const dy = space.corners[i + 1] - space.y
    const k = 1 - inset / Math.hypot(dx, dy)
    return [space.x + dx * k, space.y + dy * k]
  })
}

/** Separating-axis test for two parallelograms. */
function overlaps(a: Space, b: Space, inset: number) {
  if (a.level !== b.level || Math.hypot(a.x - b.x, a.y - b.y) > 9) return false
  const pa = shrunk(a, inset)
  const pb = shrunk(b, inset)
  for (const poly of [pa, pb])
    for (let i = 0; i < 2; i++) {
      const [x1, y1] = poly[i]
      const [x2, y2] = poly[i + 1]
      const spread = (points: [number, number][]) => points.map(([x, y]) => x * (y2 - y1) + y * (x1 - x2))
      const [sa, sb] = [spread(pa), spread(pb)]
      if (Math.max(...sa) <= Math.min(...sb) || Math.max(...sb) <= Math.min(...sa)) return false
    }
  return true
}

describe('campus registry', () => {
  test('has every lot on the official parking map', () => {
    expect(LOTS.map((l) => l.id)).toEqual(OFFICIAL)
    expect(lotOf('22')).toMatchObject({ name: 'Lot 22', place: 'Student Center' })
    expect(lotOf('50')).toMatchObject({ name: 'Lots 50 & 51', place: 'Bluford Residence Hall' })
    expect(lotOf('DECK').name).toBe('Obermeyer Parking Deck')
  })

  test('the deck has 514 spaces over three levels', () => {
    const deck = spacesInLot('DECK')
    expect(deck).toHaveLength(514)
    expect(lotOf('DECK').levels).toEqual([1, 2, 3])
    expect(lotOf('22').levels).toEqual([1])
    expect(new Set(deck.map((s) => s.level))).toEqual(new Set([1, 2, 3]))
  })

  test('numbers spaces per lot and sensors campus-wide', () => {
    expect(spaceById('DECK-001')?.sensorId).toBe('AGS-0001')
    expect(spaceById('1-001')?.sensorId).toBe('AGS-0515')
    expect(spaceById('22-093')).toMatchObject({ lotId: '22', number: 93 })
    expect(spaceById('22-094')).toBeUndefined()
    expect(SPACES.at(-1)?.sensorId).toBe(`AGS-${SPACES.length}`)
    expect(new Set(SPACES.map((s) => s.id)).size).toBe(SPACES.length)
    for (const lot of LOTS) expect(spacesInLot(lot.id).map((s) => s.number)).toEqual(spacesInLot(lot.id).map((_, i) => i + 1))
  })

  test('looks spaces up by sensor', () => {
    expect(spaceBySensor('AGS-0515')?.id).toBe('1-001')
    expect(spaceBySensor('AGS-9999')).toBeUndefined()
  })

  test('recognizes lot ids', () => {
    expect(isLotId('A3')).toBe(true)
    expect(isLotId('99')).toBe(false)
    expect(isLotId(undefined)).toBe(false)
  })

  test('every lot names places that exist', () => {
    const names = new Set(PLACES.map((p) => p.name))
    for (const lot of LOTS) for (const name of lot.near) expect(names.has(name), `${lot.name}: ${name}`).toBe(true)
  })

  test('no two stalls overlap', () => {
    const clashes: string[] = []
    const sorted = [...SPACES].sort((a, b) => a.x - b.x)
    for (let i = 0; i < sorted.length; i++)
      for (let j = i + 1; j < sorted.length && sorted[j].x - sorted[i].x < 9; j++)
        if (overlaps(sorted[i], sorted[j], 0.45)) clashes.push(`${sorted[i].id}/${sorted[j].id}`)
    expect(clashes).toEqual([])
  })

  test('stalls are the size of real parking spaces', () => {
    for (const s of SPACES) {
      const width = Math.hypot(s.corners[2] - s.corners[0], s.corners[3] - s.corners[1])
      expect(width, s.id).toBeGreaterThan(2.1)
      expect(width, s.id).toBeLessThan(7.5)
    }
  })

  test('ranks spaces in a lot from closest to farthest', () => {
    const lot = [...spacesInLot('22')].sort((a, b) => a.farness - b.farness)
    expect(lot[0].farness).toBe(0)
    expect(lot.at(-1)!.farness).toBe(1)
    expect(lot[0].distance).toBeLessThan(lot.at(-1)!.distance)
  })
})

describe('finding things on the map', () => {
  test('a point on a stall finds that space, on the level being shown', () => {
    const space = spaceById('22-014')!
    expect(spaceAt(space, 1)?.id).toBe('22-014')
    const upstairs = spacesInLot('DECK').find((s) => s.level === 3)!
    expect(spaceAt(upstairs, 3)?.id).toBe(upstairs.id)
    expect(spaceAt(upstairs, 1)?.level).toBe(1)
    expect(spaceAt({ x: 5000, y: 5000 }, 1)).toBeUndefined()
  })

  test('a point anywhere on the pavement finds the lot', () => {
    for (const lot of LOTS) expect(lotAt(spacesInLot(lot.id)[0])?.id, lot.name).toBe(lot.id)
    expect(lotAt({ x: 5000, y: 5000 })).toBeUndefined()
  })
})

describe('places and walking', () => {
  test('finds a place by its link name', () => {
    expect(placeBySlug('bluford-library')?.name).toBe('Bluford Library')
    expect(placeBySlug('c-h-moore-agricultural-research-station')).toBeTruthy()
    expect(placeBySlug('hogwarts')).toBeUndefined()
    expect(new Set(PLACES.map((p) => p.slug)).size).toBe(PLACES.length)
  })

  test('walking times are believable', () => {
    const library = placeBySlug('bluford-library')!
    expect(walkMinutes(lotOf('34').center, library)).toBeLessThanOrEqual(2)
    expect(walkMinutes(lotOf('22').center, library)).toBeGreaterThanOrEqual(7)
    expect(walkMinutes(library, library)).toBe(1)
  })

  test('Lot 27 is drawn in an inset but measured from where it really is', () => {
    expect(walkMinutes(lotOf('27').center, placeBySlug('student-center')!)).toBeGreaterThan(14)
    expect(walkMinutes(lotOf('27').center, placeBySlug('1020-wendover-building')!)).toBeLessThanOrEqual(2)
  })

  test('directions point at the real lot', () => {
    const at = (id: string) => /destination=([\d.-]+)%2C([\d.-]+)/.exec(directionsUrl(lotOf(id).center))!.slice(1).map(Number)
    const [lat, lon] = at('22')
    expect(lat).toBeCloseTo(36.079, 2)
    expect(lon).toBeCloseTo(-79.771, 2)
    expect(at('27')[0]).toBeCloseTo(36.0873, 3)
  })
})
