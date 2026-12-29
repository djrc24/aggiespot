import type { Point } from './types'

/** Where x = 0, y = 0 sits on Earth, and meters per degree there. */
const ORIGIN = { lat: 36.0765, lon: -79.7735 }
const METERS_PER_DEGREE = { lat: 110_960, lon: 90_076 }

/**
 * Lot 27 is about a kilometer north of everything else. The map draws it closer,
 * inside a circle in the corner, and this is how far it was moved.
 */
export const INSET = { x: -530, y: -545, r: 92, shift: { x: -720, y: 655 } }

const inInset = (p: Point) => Math.hypot(p.x - INSET.x, p.y - INSET.y) <= INSET.r + 40

/** Undoes the inset, so distances and directions use the real spot. */
export const actualPosition = (p: Point): Point =>
  inInset(p) ? { x: p.x - INSET.shift.x, y: p.y - INSET.shift.y } : p

export function toLatLon(p: Point): { lat: number; lon: number } {
  const { x, y } = actualPosition(p)
  return { lat: ORIGIN.lat - y / METERS_PER_DEGREE.lat, lon: ORIGIN.lon + x / METERS_PER_DEGREE.lon }
}

/** Sidewalks are rarely straight lines, so real walks run about a quarter longer. */
const DETOUR = 1.25
const METERS_PER_MINUTE = 80

/** Whole minutes on foot, never less than one. */
export function walkMinutes(from: Point, to: Point): number {
  const a = actualPosition(from)
  const b = actualPosition(to)
  return Math.max(1, Math.round((Math.hypot(a.x - b.x, a.y - b.y) * DETOUR) / METERS_PER_MINUTE))
}

/** Opens driving directions in whichever maps app the phone uses for Google Maps links. */
export function directionsUrl(p: Point): string {
  const { lat, lon } = toLatLon(p)
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: `${lat.toFixed(6)},${lon.toFixed(6)}`, travelmode: 'driving' })}`
}
