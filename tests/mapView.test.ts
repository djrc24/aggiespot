import { describe, expect, test } from 'vitest'
import { LOTS } from '@/domain/campus'
import { canReuse, SPARE, campusView, CAMPUS_BOUNDS, clampView, fitBounds, limits, toScreen, toWorld, zoomAt, type Size } from '@/pages/map/mapView'
import { layoutPins, PIN } from '@/pages/map/pins'

const size: Size = { width: 1000, height: 700 }

describe('map camera', () => {
  test('screen and world positions convert both ways', () => {
    const view = { x: 40, y: -120, k: 2.5 }
    const world = toWorld({ x: 130, y: 610 }, view, size)
    const back = toScreen(world, view, size)
    expect(back.x).toBeCloseTo(130)
    expect(back.y).toBeCloseTo(610)
    expect(toScreen({ x: 40, y: -120 }, view, size)).toEqual({ x: 500, y: 350 })
  })

  test('fitting shows all of an area, centered', () => {
    const view = fitBounds(CAMPUS_BOUNDS, size, 30)
    const a = toScreen({ x: CAMPUS_BOUNDS.x0, y: CAMPUS_BOUNDS.y0 }, view, size)
    const b = toScreen({ x: CAMPUS_BOUNDS.x1, y: CAMPUS_BOUNDS.y1 }, view, size)
    expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(29.9)
    expect(b.x).toBeLessThanOrEqual(970.1)
    expect(b.y).toBeLessThanOrEqual(670.1)
  })

  test.each([[{ width: 1040, height: 836 }, 'bottom'], [{ width: 375, height: 430 }, 'top']] as const)('the opening view keeps every lot clear of the legend on %o', (screen, side) => {
    const view = campusView(screen)
    for (const { bounds, name } of LOTS) {
      const top = toScreen({ x: bounds.x0, y: bounds.y0 }, view, screen)
      const bottom = toScreen({ x: bounds.x1, y: bounds.y1 }, view, screen)
      expect(Math.min(top.x, top.y - (side === 'top' ? 46 : 0)), name).toBeGreaterThanOrEqual(0)
      expect(bottom.x, name).toBeLessThanOrEqual(screen.width)
      expect(bottom.y, name).toBeLessThanOrEqual(screen.height - (side === 'bottom' ? 46 : 0))
    }
  })

  test('the campus view includes every lot', () => {
    for (const { bounds, name } of LOTS) {
      expect(bounds.x0, name).toBeGreaterThanOrEqual(CAMPUS_BOUNDS.x0)
      expect(bounds.x1, name).toBeLessThanOrEqual(CAMPUS_BOUNDS.x1)
      expect(bounds.y0, name).toBeGreaterThanOrEqual(CAMPUS_BOUNDS.y0)
      expect(bounds.y1, name).toBeLessThanOrEqual(CAMPUS_BOUNDS.y1)
    }
  })

  test('zooming keeps the point under the cursor in place', () => {
    const view = { x: 0, y: 0, k: 1 }
    const cursor = { x: 800, y: 200 }
    const before = toWorld(cursor, view, size)
    const after = toWorld(cursor, zoomAt(view, 2, cursor, size), size)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })

  test('zoom stops at both ends, and the map cannot be dragged out of sight', () => {
    const { min, max } = limits(size)
    expect(zoomAt({ x: 0, y: 0, k: max }, 4, { x: 1, y: 1 }, size)).toEqual({ x: 0, y: 0, k: max })
    expect(zoomAt({ x: 0, y: 0, k: min }, 0.1, { x: 500, y: 350 }, size).k).toBe(min)
    const far = clampView({ x: 9999, y: -9999, k: 1 }, size)
    expect(far.x).toBeLessThanOrEqual(CAMPUS_BOUNDS.x1)
    expect(far.y).toBeGreaterThanOrEqual(CAMPUS_BOUNDS.y0)
  })
})

describe('reusing the drawn streets', () => {
  const size = { width: 1000, height: 800 }
  const drawn = { view: { x: 0, y: 0, k: 2 }, size, dpr: 2 }
  const spareX = (size.width * (SPARE - 1)) / 2 / 2

  test('covers a pan until the spare edge runs out', () => {
    expect(canReuse(drawn, { ...drawn, view: { x: spareX - 1, y: 0, k: 2 } }, false)).toBe(true)
    expect(canReuse(drawn, { ...drawn, view: { x: spareX + 1, y: 0, k: 2 } }, false)).toBe(false)
  })

  test('is stretched while the map moves and redrawn sharp once it stops', () => {
    const closer = { ...drawn, view: { x: 0, y: 0, k: 3 } }
    expect(canReuse(drawn, closer, true)).toBe(true)
    expect(canReuse(drawn, closer, false)).toBe(false)
  })

  test('is not stretched too far, or past its edges when zooming out', () => {
    expect(canReuse(drawn, { ...drawn, view: { x: 0, y: 0, k: 5 } }, true)).toBe(false)
    expect(canReuse(drawn, { ...drawn, view: { x: 0, y: 0, k: 1 } }, true)).toBe(false)
  })

  test('is redrawn when the window or screen changes', () => {
    expect(canReuse(drawn, { ...drawn, size: { width: 900, height: 800 } }, true)).toBe(false)
    expect(canReuse(drawn, { ...drawn, dpr: 1 }, true)).toBe(false)
  })
})

describe('lot pins', () => {
  const pins = LOTS.map((lot) => ({ id: lot.id, center: lot.center, priority: lot.capacity }))
  const boxes = (k: number, selected?: string) => {
    const layout = layoutPins(pins, k, selected)
    return pins.map((p) => {
      const { mode, dx, dy } = layout.get(p.id)!
      return { id: p.id, x: p.center.x * k + dx, y: p.center.y * k + dy, ...PIN[mode], mode, shift: Math.hypot(dx, dy) }
    })
  }

  test.each([0.26, 0.35, 0.65, 1, 2, 5])('pins never cover each other at %f pixels per meter', (k) => {
    const full = boxes(k).filter((b) => b.mode !== 'hidden')
    for (const a of full)
      for (const b of full)
        if (a.id < b.id) expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2, `${a.id}/${b.id}`).toBe(true)
  })

  test('more pins fit, and more show numbers, as you zoom in', () => {
    const shown = (k: number) => boxes(k).filter((b) => b.mode !== 'hidden').length
    const numbered = (k: number) => boxes(k).filter((b) => b.mode === 'count' || b.mode === 'named').length
    expect(shown(0.26)).toBeGreaterThan(20)
    expect(shown(0.58)).toBeGreaterThan(38)
    expect(shown(1)).toBe(LOTS.length)
    expect(numbered(0.65)).toBeGreaterThan(24)
    expect(numbered(2)).toBe(LOTS.length)
  })

  test('a pin moves over a little when that makes room for its number', () => {
    const layout = boxes(0.578)
    for (const id of ['12', '17']) expect(layout.find((b) => b.id === id)!.mode, id).toBe('count')
    for (const { id, shift } of layout) expect(shift, id).toBeLessThanOrEqual(24)
  })

  test('no pin runs off a phone screen in the opening view', () => {
    const phone = { width: 375, height: 454 }
    const view = campusView(phone)
    for (const { id, x, width, mode } of boxes(view.k).map((b) => ({ ...b, x: b.x - view.x * view.k + phone.width / 2 }))) {
      if (mode === 'hidden') continue
      expect(x - width / 2, id).toBeGreaterThanOrEqual(0)
      expect(x + width / 2, id).toBeLessThanOrEqual(phone.width)
    }
  })

  test('the selected lot always keeps its full pin', () => {
    expect(layoutPins(pins, 0.2, '5').get('5')!.mode).toBe('named')
  })
})
