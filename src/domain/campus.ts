import lotGeometry from './data/lots.json'
import placeData from './data/places.json'
import { LOT_INFO } from './lots'
import type { Bounds, Lot, LotId, Place, Point, Space } from './types'

/**
 * The registry of lots, spaces and sensors. In a deployment this is the
 * installation record: which sensor sits in which space, and its baseline.
 */

/**
 * One painted row of stalls, traced from an aerial photo, in meters:
 * head line from (x1, y1) to (x2, y2), direction into the stalls (vx, vy), number of
 * stalls, stall depth, which are accessible, which are striped off, and the deck level
 * (0 for surface lots).
 */
type Row = [x1: number, y1: number, x2: number, y2: number, vx: number, vy: number, count: number, depth: number, accessible: number[], skipped: number[], level: number]

const geometry = new Map((lotGeometry as unknown as { id: LotId; rows: Row[]; outline: number[][] }[]).map((l) => [l.id, l]))

const pad = (n: number, width: number) => String(n).padStart(width, '0')

/** Earth's field is close to 50 µT here; nearby steel shifts each sensor a little. */
function calibratedBaseline(sensorNumber: number): number {
  const spread = Math.abs(Math.sin(sensorNumber * 12.9898) * 43758.5453) % 1
  return Math.round((48.2 + spread * 2.8) * 10) / 10
}

/* ---- Places ------------------------------------------------------------ */

/** What people call these buildings when it isn't the name on the sign. */
const ALIASES: Record<string, string[]> = {
  'General Classroom Building': ['GCB'],
  'Student Center': ['union', 'student union', 'bookstore'],
  'Williams Dining Hall': ['the caf', 'cafeteria', 'dining'],
  'Campus Recreation Center': ['rec center', 'gym'],
  'Moore Gym': ['Corbett'],
  'Corbett Sports Center': ['gym', 'basketball'],
  'Truist Stadium': ['football', 'Aggie Stadium'],
  'War Memorial Stadium': ['baseball', 'park and ride'],
  'Martin Engineering Research and Innovation Complex': ['ERIC', 'engineering'],
  'Blount Student Health Center': ['clinic', 'doctor'],
  'Dowdy Building': ['administration', 'financial aid', 'registrar'],
  'Obermeyer Parking Deck': ['parking office', 'parking services'],
}

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const PLACES: Place[] = placeData.map((p) => ({ ...p, slug: slugify(p.name), aliases: ALIASES[p.name] ?? [] }))

const placesByName = new Map(PLACES.map((p) => [p.name, p]))
const placesBySlug = new Map(PLACES.map((p) => [p.slug, p]))
export const placeNamed = (name: string): Place | undefined => placesByName.get(name)
export const placeBySlug = (slug: string | undefined): Place | undefined => placesBySlug.get(slug ?? '')

/* ---- Spaces ------------------------------------------------------------ */

let sensorCount = 0

function buildSpaces(lotId: LotId, entrance: Point): Space[] {
  const spaces: Space[] = []
  for (const [x1, y1, x2, y2, vx, vy, count, depth, accessible, skipped, level] of geometry.get(lotId)!.rows) {
    const [sx, sy] = [(x2 - x1) / count, (y2 - y1) / count]
    const [dx, dy] = [vx * depth, vy * depth]
    // Cars nose in, except along a curb, where they sit in line with the row.
    const parallel = depth < Math.hypot(sx, sy)
    const heading = parallel ? Math.atan2(sy, sx) : Math.atan2(-vy, -vx)
    for (let i = 0; i < count; i++) {
      if (skipped.includes(i)) continue
      const [ax, ay] = [x1 + sx * i, y1 + sy * i]
      const x = ax + (sx + dx) / 2
      const y = ay + (sy + dy) / 2
      const sensorNumber = ++sensorCount
      spaces.push({
        id: `${lotId}-${pad(spaces.length + 1, 3)}`,
        number: spaces.length + 1,
        lotId,
        level: level || 1,
        sensorId: `AGS-${pad(sensorNumber, 4)}`,
        baselineUt: calibratedBaseline(sensorNumber),
        accessible: accessible.includes(i),
        x,
        y,
        corners: [ax, ay, ax + sx, ay + sy, ax + sx + dx, ay + sy + dy, ax + dx, ay + dy],
        heading,
        // Each floor up costs a driver about as much as another 90 m on foot.
        distance: Math.hypot(x - entrance.x, y - entrance.y) + (level > 1 ? (level - 1) * 90 : 0),
        farness: 0,
      })
    }
  }
  const ranked = [...spaces].sort((a, b) => a.distance - b.distance)
  ranked.forEach((space, i) => (space.farness = ranked.length > 1 ? i / (ranked.length - 1) : 0))
  return spaces
}

/* ---- Lots -------------------------------------------------------------- */

/** Same winding for every polygon, so overlapping ones fill as one shape. */
function clockwise(points: number[]): number[] {
  let area = 0
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length
    area += points[i] * points[j + 1] - points[j] * points[i + 1]
  }
  if (area >= 0) return points
  const flipped: number[] = []
  for (let i = points.length - 2; i >= 0; i -= 2) flipped.push(points[i], points[i + 1])
  return flipped
}

const AISLE = 6.4

/** The mapped outline, plus the ground under each row. Lots without an outline also get an aisle per row. */
function buildPavement(lotId: LotId): number[][] {
  const { rows, outline } = geometry.get(lotId)!
  const strips = rows.map(([x1, y1, x2, y2, vx, vy, , depth]) => {
    const out = depth + (outline.length || depth < 3 ? 0.4 : AISLE)
    return clockwise([x1 - vx * 0.4, y1 - vy * 0.4, x2 - vx * 0.4, y2 - vy * 0.4, x2 + vx * out, y2 + vy * out, x1 + vx * out, y1 + vy * out])
  })
  return [...outline.map(clockwise), ...strips]
}

function boundsOf(spaces: Space[]): Bounds {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const { corners } of spaces)
    for (let i = 0; i < 8; i += 2) {
      box.x0 = Math.min(box.x0, corners[i])
      box.x1 = Math.max(box.x1, corners[i])
      box.y0 = Math.min(box.y0, corners[i + 1])
      box.y1 = Math.max(box.y1, corners[i + 1])
    }
  return box
}

const spacesByLot = new Map(LOT_INFO.map((info) => [info.id, buildSpaces(info.id, placeNamed(info.near[0])!)]))

export const LOTS: Lot[] = LOT_INFO.map((info) => {
  const spaces = spacesByLot.get(info.id)!
  const mean = (key: 'x' | 'y') => spaces.reduce((sum, s) => sum + s[key], 0) / spaces.length
  return {
    ...info,
    levels: [...new Set(spaces.map((s) => s.level))].sort(),
    capacity: spaces.length,
    accessible: spaces.filter((s) => s.accessible).length,
    center: { x: mean('x'), y: mean('y') },
    bounds: boundsOf(spaces),
    pavement: buildPavement(info.id),
  }
})

export const SPACES: Space[] = LOTS.flatMap((lot) => spacesByLot.get(lot.id)!)

const lotsById = new Map(LOTS.map((l) => [l.id, l]))
const spacesById = new Map(SPACES.map((s) => [s.id, s]))
const spacesBySensor = new Map(SPACES.map((s) => [s.sensorId, s]))

export const spacesInLot = (id: LotId): Space[] => spacesByLot.get(id)!
export const lotOf = (id: LotId): Lot => lotsById.get(id)!
export const isLotId = (value: string | undefined | null): value is LotId => lotsById.has(value ?? '')
export const spaceById = (id: string): Space | undefined => spacesById.get(id)
export const spaceBySensor = (sensorId: string): Space | undefined => spacesBySensor.get(sensorId)

/* ---- Hit testing ------------------------------------------------------- */

function insidePolygon({ x, y }: Point, points: number[]): boolean {
  let inside = false
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [points[i], points[i + 1], points[j], points[j + 1]]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** The lot under a point on the map. Where outlines touch, the one with a stall there wins. */
export function lotAt(point: Point): Lot | undefined {
  const near = LOTS.filter(({ bounds: b }) => point.x > b.x0 - 40 && point.x < b.x1 + 40 && point.y > b.y0 - 40 && point.y < b.y1 + 40)
  const stall = near.find((lot) => spacesInLot(lot.id).some((s) => insidePolygon(point, s.corners)))
  return stall ?? near.find((lot) => lot.pavement.some((polygon) => insidePolygon(point, polygon)))
}

/** The space under a point. `level` says which floor of the deck is showing. */
export function spaceAt(point: Point, level: number): Space | undefined {
  const lot = lotAt(point)
  return lot && spacesInLot(lot.id).find((s) => (lot.levels.length === 1 || s.level === level) && insidePolygon(point, s.corners))
}
