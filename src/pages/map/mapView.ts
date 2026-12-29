import { LOTS } from '@/domain/campus'
import { INSET } from '@/domain/geo'
import type { Bounds, Point } from '@/domain/types'

/** Where the camera is: the world point at the center of the screen, and pixels per meter. */
export interface View extends Point {
  k: number
}

export interface Size {
  width: number
  height: number
}

export const CAMPUS_BOUNDS: Bounds = {
  x0: Math.min(INSET.x - INSET.r, ...LOTS.map((l) => l.bounds.x0)) - 12,
  y0: Math.min(INSET.y - INSET.r, ...LOTS.map((l) => l.bounds.y0)) - 12,
  x1: Math.max(...LOTS.map((l) => l.bounds.x1)) + 12,
  y1: Math.max(...LOTS.map((l) => l.bounds.y1)) + 12,
}

const CLOSEST = 34

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export const toScreen = (p: Point, view: View, size: Size): Point => ({
  x: (p.x - view.x) * view.k + size.width / 2,
  y: (p.y - view.y) * view.k + size.height / 2,
})

export const toWorld = (p: Point, view: View, size: Size): Point => ({
  x: (p.x - size.width / 2) / view.k + view.x,
  y: (p.y - size.height / 2) / view.k + view.y,
})

/** The view that shows all of an area with `padding` pixels to spare. */
export function fitBounds({ x0, y0, x1, y1 }: Bounds, size: Size, padding: number, closest = CLOSEST): View {
  const room = (length: number) => Math.max(length - padding * 2, 40)
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(room(size.width) / (x1 - x0), room(size.height) / (y1 - y0), closest) }
}

const LEGEND = 46

/** Fits an area clear of the legend, which runs along the bottom on wide screens and across the top on phones. */
export function fitClear(bounds: Bounds, size: Size, padding: number, closest?: number): View {
  const side = size.width < 600 ? -1 : 1
  const view = fitBounds(bounds, { ...size, height: size.height - LEGEND }, padding, closest)
  return { ...view, y: view.y + (side * LEGEND) / 2 / view.k }
}

export const campusView = (size: Size): View => fitClear(CAMPUS_BOUNDS, size, size.width < 600 ? 24 : 14)

export function limits(size: Size): { min: number; max: number } {
  return { min: fitBounds(CAMPUS_BOUNDS, size, 0).k * 0.85, max: CLOSEST }
}

export function clampView(view: View, size: Size): View {
  const { min, max } = limits(size)
  return {
    x: clamp(view.x, CAMPUS_BOUNDS.x0, CAMPUS_BOUNDS.x1),
    y: clamp(view.y, CAMPUS_BOUNDS.y0, CAMPUS_BOUNDS.y1),
    k: clamp(view.k, min, max),
  }
}

/** Zooms while holding one screen point still. */
export function zoomAt(view: View, factor: number, at: Point, size: Size): View {
  const { min, max } = limits(size)
  const k = clamp(view.k * factor, min, max)
  const slack = 1 / view.k - 1 / k
  return clampView({ x: view.x + (at.x - size.width / 2) * slack, y: view.y + (at.y - size.height / 2) * slack, k }, size)
}

/** A point `t` of the way through a flight between two views. Zooming heads straight for the target. */
export function between(a: View, b: View, t: number): View {
  const k = a.k * (b.k / a.k) ** t
  const zooming = Math.abs(Math.log(b.k / a.k)) > 0.05
  const along = zooming ? (1 / a.k - 1 / k) / (1 / a.k - 1 / b.k) : t
  return { x: a.x + (b.x - a.x) * along, y: a.y + (b.y - a.y) * along, k }
}

/** What a drawing of the streets was made for. */
export interface Frame {
  view: View
  size: Size
  dpr: number
}

/** The streets are drawn this many times larger than the map, so a pan has room to slide. */
export const SPARE = 1.4
const MOST_STRETCH = 2

/** Whether streets drawn for one view will do for another. A stretched copy is fine, but only while the map is moving. */
export function canReuse(drawn: Frame, now: Frame, moving: boolean): boolean {
  if (drawn.dpr !== now.dpr || drawn.size.width !== now.size.width || drawn.size.height !== now.size.height) return false
  const stretch = now.view.k / drawn.view.k
  if (stretch !== 1 && (!moving || stretch > MOST_STRETCH)) return false
  const covers = (from: number, to: number, length: number) =>
    Math.abs(to - from) + length / now.view.k / 2 <= (length * SPARE) / drawn.view.k / 2
  return covers(drawn.view.x, now.view.x, now.size.width) && covers(drawn.view.y, now.view.y, now.size.height)
}
