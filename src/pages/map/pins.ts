import type { LotId, Point } from '@/domain/types'

/** named: lot and count. count: just the number. dot: too crowded for a number. hidden: too crowded for a dot. */
export type PinMode = 'named' | 'count' | 'dot' | 'hidden'

/** Room each pin takes up, in pixels. */
export const PIN: Record<PinMode, { width: number; height: number }> = {
  named: { width: 138, height: 32 },
  count: { width: 54, height: 28 },
  dot: { width: 18, height: 18 },
  hidden: { width: 0, height: 0 },
}

const NAMES_FROM = 1.7

/** How far a pin may move off its lot to fit, in pixels, nearest first. */
const SHIFTS = [[0, 0], [0, -8], [0, 8], [-12, 0], [12, 0], [0, -14], [0, 14], [-12, -10], [12, -10], [-12, 10], [12, 10], [-22, 0], [22, 0]]

export interface PinSpot {
  mode: PinMode
  dx: number
  dy: number
}

/**
 * Picks the largest pin each lot can have without covering another lot's.
 * Bigger lots choose first. Zooming in makes room for the rest.
 */
export function layoutPins(pins: { id: LotId; center: Point; priority: number }[], k: number, selected?: LotId): Map<LotId, PinSpot> {
  const order = [...pins].sort((a, b) => Number(b.id === selected) - Number(a.id === selected) || b.priority - a.priority)
  const placed: { x: number; y: number; width: number; height: number }[] = []
  const spots = new Map<LotId, PinSpot>()
  // The outermost lots sit near the edge of the opening view, so nothing moves out past them.
  const xs = pins.map((p) => p.center.x * k)
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  for (const { id, center } of order) {
    const [x, y] = [center.x * k, center.y * k]
    const fit = (mode: PinMode, shifts = SHIFTS): PinSpot | undefined => {
      const { width, height } = PIN[mode]
      const shift = shifts.find(([dx, dy]) =>
        x + dx >= left && x + dx <= right &&
        placed.every((p) => Math.abs(p.x - x - dx) >= (p.width + width) / 2 || Math.abs(p.y - y - dy) >= (p.height + height) / 2))
      return shift && { mode, dx: shift[0], dy: shift[1] }
    }
    const spot = id === selected
      ? { mode: 'named' as const, dx: 0, dy: 0 }
      : (k >= NAMES_FROM && fit('named')) || fit('count') || fit('dot', SHIFTS.slice(0, 1)) || { mode: 'hidden' as const, dx: 0, dy: 0 }
    spots.set(id, spot)
    if (spot.mode !== 'hidden') placed.push({ x: x + spot.dx, y: y + spot.dy, ...PIN[spot.mode] })
  }
  return spots
}
