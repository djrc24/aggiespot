import { Minus, Plus, Scan } from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useStore } from '@/app/StoreProvider'
import { OpenDonut } from '@/components/availability'
import { DRIVER_STATUS } from '@/components/status'
import { LOTS, lotAt, spaceAt, spaceById } from '@/domain/campus'
import type { Bounds, Lot, LotId, Place, Point, Space } from '@/domain/types'
import type { SpaceState } from '@/store/parkingState'
import type { LotRow } from '@/store/queries'
import { between, campusView, clampView, fitClear, limits, toScreen, toWorld, zoomAt, type Size, type View } from './mapView'
import { MapLegend } from './MapLegend'
import { paint, PULSE_MS, type Box } from './paint'
import { layoutPins, PIN, type PinMode } from './pins'

const FLIGHT_MS = 650
const SETTLE_MS = 120
const STEP = 1.6
/** From here in, a click picks a space. Farther out it picks the whole lot. */
const SPACES_FROM = 3
/** Close up, pins sit above their lot so they don't cover its spaces. */
const PINS_ABOVE_FROM = 2.6

interface CampusMapProps {
  /** Lots the driver can use, best first. The others are faded. */
  rows: LotRow[]
  lot?: Lot
  space?: Space
  to?: Place
  level: number
  accessible: boolean
  onSelectLot(id: LotId): void
  onSelectSpace(space: Space): void
}

const prefersStillness = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const anchorOf = (lot: Lot, k: number): Point =>
  k >= PINS_ABOVE_FROM ? { x: lot.center.x, y: lot.bounds.y0 - 22 / k } : lot.center

export function CampusMap({ rows, lot, space, to, level, accessible, onSelectLot, onSelectSpace }: CampusMapProps) {
  const store = useStore()
  const frame = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<SVGGElement>(null)
  const destination = useRef<HTMLDivElement>(null)
  const pinElements = useRef(new Map<LotId, HTMLButtonElement>())
  const size = useRef<Size>({ width: 1000, height: 700 })
  const view = useRef<View>(campusView(size.current))
  const [hovered, setHovered] = useState<LotId>()
  const [zoom, setZoom] = useState({ in: true, out: true })

  const covered = useMemo(() => new Set(rows.map((r) => r.lot.id)), [rows])
  const counts = useMemo(() => new Map(rows.map((r) => [r.lot.id, r])), [rows])
  const [modes, setModes] = useState(() => layoutPins(LOTS.map((l) => ({ id: l.id, center: l.center, priority: l.capacity })), view.current.k))

  /* ---- Drawing: one frame at a time, only when something changed ---- */

  const pending = useRef(0)
  const draw = useRef<() => void>(() => {})
  /** When the camera last moved. The map settles into its sharpest drawing a moment later. */
  const movedAt = useRef(-Infinity)
  const settling = useRef(0)
  const requestDraw = useCallback(() => {
    pending.current ||= requestAnimationFrame(() => {
      pending.current = 0
      draw.current()
    })
  }, [])

  useLayoutEffect(() => {
    draw.current = () => {
      const { current: v } = view
      const { current: s } = size
      const layout = layoutPins(LOTS.map((l) => ({ id: l.id, center: anchorOf(l, v.k), priority: covered.has(l.id) ? l.capacity : 0 })), v.k, lot?.id)
      setModes((old) => (LOTS.every((l) => old.get(l.id)!.mode === layout.get(l.id)!.mode) ? old : layout))

      const boxes: Box[] = []
      for (const l of LOTS) {
        const anchor = anchorOf(l, v.k)
        const { mode, dx, dy } = layout.get(l.id)!
        const at = toScreen(anchor, v, s)
        const element = pinElements.current.get(l.id)
        if (element) element.style.transform = `translate(${(at.x + dx).toFixed(1)}px, ${(at.y + dy).toFixed(1)}px) translate(-50%, -50%)`
        boxes.push({ x: anchor.x * v.k + dx, y: anchor.y * v.k + dy, ...PIN[mode] })
      }
      overlay.current?.setAttribute('transform', `translate(${s.width / 2 - v.x * v.k} ${s.height / 2 - v.y * v.k}) scale(${v.k})`)
      if (to && destination.current) {
        const at = toScreen(to, v, s)
        destination.current.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`
      }
      const { min, max } = limits(s)
      const next = { in: v.k < max * 0.999, out: v.k > min * 1.001 }
      setZoom((old) => (old.in === next.in && old.out === next.out ? old : next))

      const ctx = canvas.current?.getContext('2d')
      if (!ctx) return
      const state = store.getState()
      const now = Date.now()
      const animate = state.live && !prefersStillness()
      const moving = performance.now() - movedAt.current < SETTLE_MS
      if (moving) {
        clearTimeout(settling.current)
        settling.current = window.setTimeout(requestDraw, SETTLE_MS + 20)
      }
      const recent = state.activity.filter((a) => now - a.at < PULSE_MS)
      paint(ctx, {
        view: v, size: s, dpr: window.devicePixelRatio || 1, moving, now, lots: state.lots, level, covered, recent, animate,
        selectedLot: lot?.id, selectedSpace: space, destination: to?.name, hoveredLot: hovered, spaceOf: spaceById,
      }, boxes, `${lot?.id}|${to?.slug}|${[...layout.values()].map((p) => [p.mode, p.dx, p.dy]).join()}`)
      if (animate && recent.length) requestDraw()
    }
    requestDraw()
  }, [store, covered, lot, space, to, level, hovered, requestDraw])

  useEffect(() => store.subscribe(requestDraw), [store, requestDraw])
  useEffect(() => {
    document.fonts?.ready.then(requestDraw)
    return () => {
      cancelAnimationFrame(pending.current)
      pending.current = 0
      clearTimeout(settling.current)
    }
  }, [requestDraw])

  /* ---- Camera ---- */

  const flight = useRef(0)
  /** False until someone moves the map, so resizing keeps the view fitted. */
  const moved = useRef(false)

  const jump = useCallback((next: View) => {
    cancelAnimationFrame(flight.current)
    view.current = clampView(next, size.current)
    movedAt.current = performance.now()
    requestDraw()
  }, [requestDraw])

  const fly = useCallback((target: View) => {
    if (prefersStillness()) return jump(target)
    cancelAnimationFrame(flight.current)
    const from = view.current
    const goal = clampView(target, size.current)
    const start = performance.now()
    const tick = () => {
      const t = Math.min((performance.now() - start) / FLIGHT_MS, 1)
      view.current = t === 1 ? goal : between(from, goal, 1 - (1 - t) ** 3)
      movedAt.current = performance.now()
      requestDraw()
      if (t < 1) flight.current = requestAnimationFrame(tick)
    }
    flight.current = requestAnimationFrame(tick)
  }, [jump, requestDraw])

  const zoomBy = (factor: number) => {
    moved.current = true
    fly(zoomAt(view.current, factor, { x: size.current.width / 2, y: size.current.height / 2 }, size.current))
  }

  /** The view that best shows what is selected. */
  const home = useCallback((): View => {
    const padding = size.current.width < 600 ? 20 : 48
    if (space) return { x: space.x, y: space.y, k: Math.max(view.current.k, 9) }
    if (lot) return fitClear(lot.bounds, size.current, padding, 11)
    if (to) {
      // The destination and the three shortest walks to it.
      const box: Bounds = { x0: to.x - 40, y0: to.y - 40, x1: to.x + 40, y1: to.y + 40 }
      for (const { lot: l } of rows.slice(0, 3)) {
        box.x0 = Math.min(box.x0, l.bounds.x0)
        box.y0 = Math.min(box.y0, l.bounds.y0)
        box.x1 = Math.max(box.x1, l.bounds.x1)
        box.y1 = Math.max(box.y1, l.bounds.y1)
      }
      return fitClear(box, size.current, padding, 4)
    }
    return campusView(size.current)
  }, [lot, space, to, rows])
  const latestHome = useRef(home)
  useLayoutEffect(() => { latestHome.current = home }, [home])

  // Fly to whatever was just picked. A space that is already easy to see stays put.
  const shown = useRef<{ lot?: Lot; space?: Space; to?: Place }>(undefined)
  useEffect(() => {
    const last = shown.current
    shown.current = { lot, space, to }
    if (!last) return jump(latestHome.current())
    if (last.lot === lot && last.space === space && last.to === to) return
    if (space) {
      const at = toScreen(space, view.current, size.current)
      const margin = 50
      if (view.current.k >= 5 && at.x > margin && at.y > margin && at.x < size.current.width - margin && at.y < size.current.height - margin) return
    } else if (lot && lot === last.lot) return
    moved.current = false
    fly(latestHome.current())
  }, [lot, space, to, jump, fly])

  useLayoutEffect(() => {
    const el = frame.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (!el.clientWidth || !el.clientHeight) return
      size.current = { width: el.clientWidth, height: el.clientHeight }
      const dpr = window.devicePixelRatio || 1
      canvas.current!.width = Math.round(el.clientWidth * dpr)
      canvas.current!.height = Math.round(el.clientHeight * dpr)
      if (!moved.current) {
        // A flight under way was aimed at the old size.
        cancelAnimationFrame(flight.current)
        view.current = clampView(latestHome.current(), size.current)
      }
      // Straight away: resizing a canvas clears it.
      draw.current()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  /* ---- Mouse, touch and keyboard ---- */

  const gestures = useMapGestures(frame, view, size, (next) => {
    moved.current = true
    jump(next)
  })

  const pointAt = (e: React.MouseEvent) => {
    const box = frame.current!.getBoundingClientRect()
    return toWorld({ x: e.clientX - box.left, y: e.clientY - box.top }, view.current, size.current)
  }
  const onMapClick = (e: React.MouseEvent) => {
    const point = pointAt(e)
    const found = view.current.k >= SPACES_FROM ? spaceAt(point, level) : undefined
    if (found) return onSelectSpace(found)
    const target = lotAt(point)
    if (target) onSelectLot(target.id)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return
    const v = view.current
    const pan = 80 / v.k
    const next = {
      ArrowLeft: { ...v, x: v.x - pan }, ArrowRight: { ...v, x: v.x + pan },
      ArrowUp: { ...v, y: v.y - pan }, ArrowDown: { ...v, y: v.y + pan },
    }[e.key]
    if (next) {
      e.preventDefault()
      moved.current = true
      jump(next)
    } else if (e.key === '+' || e.key === '=') zoomBy(STEP)
    else if (e.key === '-') zoomBy(1 / STEP)
  }

  return (
    <section
      ref={frame}
      aria-label="Campus map"
      tabIndex={0}
      className="relative size-full touch-none overflow-hidden bg-[#eceeec] select-none focus-visible:outline-offset-[-3px]"
      onKeyDown={onKeyDown}
      {...gestures}
    >
      <canvas
        ref={canvas}
        className={`absolute inset-0 size-full ${hovered ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        onClick={onMapClick}
        onPointerMove={(e) => e.pointerType === 'mouse' && !e.buttons && setHovered(lotAt(pointAt(e))?.id)}
        onPointerLeave={() => setHovered(undefined)}
        aria-hidden
      />

      <svg className="pointer-events-none absolute inset-0 size-full">
        <g ref={overlay}>{lot && <StallButtons lot={lot} level={level} selected={space} onSelect={onSelectSpace} />}</g>
      </svg>

      <div className="pointer-events-none absolute inset-0">
        {LOTS.map((l) => (
          <LotPin
            key={l.id}
            lot={l}
            mode={modes.get(l.id)!.mode}
            row={counts.get(l.id)}
            selected={l === lot}
            accessible={accessible}
            elements={pinElements}
            onSelect={onSelectLot}
          />
        ))}
        {to && (
          <div ref={destination} className="absolute top-0 left-0 z-20 flex flex-col items-center">
            <span className="rounded-md bg-ink px-2.5 pt-1.5 pb-1 text-sm leading-none font-bold whitespace-nowrap text-white shadow-md">{to.name}</span>
            <span className="-mt-1 size-2.5 rotate-45 bg-ink" aria-hidden />
          </div>
        )}
      </div>

      <MapLegend />
      <div className="absolute right-3 bottom-8 flex flex-col overflow-hidden rounded-lg border border-line bg-white shadow-[0_2px_8px_rgb(10_37_64/0.14)] md:right-4">
        {/* On phones these would cover several lots, and pinching or tapping a lot does the same. */}
        <MapButton label="Zoom in" className="max-sm:hidden" disabled={!zoom.in} onClick={() => zoomBy(STEP)}><Plus /></MapButton>
        <MapButton label="Zoom out" className="max-sm:hidden" disabled={!zoom.out} onClick={() => zoomBy(1 / STEP)}><Minus /></MapButton>
        <MapButton label="Show whole campus" onClick={() => { moved.current = false; fly(campusView(size.current)) }}><Scan /></MapButton>
      </div>
      <p className="absolute right-0 bottom-0 bg-white/75 px-2 pt-1 pb-0.5 text-[11px] leading-tight text-body [&_a:hover]:underline">
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors, NC OneMap
      </p>
    </section>
  )
}

function MapButton({ label, children, className = '', ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-10 place-items-center border-b border-line text-ink transition-colors last:border-0 hover:bg-ground focus-visible:outline-offset-[-2px] disabled:text-offline/50 disabled:hover:bg-white [&_svg]:size-5 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

/* ---- Pins ---------------------------------------------------------------- */

interface LotPinProps {
  lot: Lot
  mode: PinMode
  /** Missing when the driver's permit doesn't cover this lot. */
  row?: LotRow
  selected: boolean
  accessible: boolean
  elements: RefObject<Map<LotId, HTMLButtonElement>>
  onSelect(id: LotId): void
}

const shortName = (lot: Lot) => (lot.kind === 'deck' ? 'Deck' : lot.name)

const LotPin = memo(function LotPin({ lot, mode, row, selected, accessible, elements, onSelect }: LotPinProps) {
  const label = row ? `${row.open} of ${row.total} ${accessible ? 'accessible spaces ' : ''}open` : 'not covered by this permit'
  const full = row?.open === 0
  const tone = selected ? 'bg-aggie text-white' : full ? 'bg-occupied text-white' : 'bg-white text-ink'
  return (
    <button
      ref={(el) => {
        if (el) elements.current.set(lot.id, el)
        return () => void elements.current.delete(lot.id)
      }}
      type="button"
      // The list beside the map has the same links, so tabbing doesn't have to cross 42 pins.
      tabIndex={-1}
      aria-label={`${lot.name}, ${lot.place}: ${label}`}
      title={`${lot.name}, ${lot.place}`}
      onClick={() => onSelect(lot.id)}
      hidden={mode === 'hidden' || (!row && !selected)}
      className={`group pointer-events-auto absolute top-0 left-0 grid place-items-center rounded-full p-1 hover:z-10 [&[hidden]]:hidden focus-visible:z-10 ${selected ? 'z-10' : ''}`}
    >
      {mode === 'dot' ? (
        <span className={`grid size-[18px] place-items-center rounded-full shadow-[0_1px_4px_rgb(10_37_64/0.45)] transition-transform group-hover:scale-125 ${tone}`}>
          <OpenDonut open={row?.open ?? 0} total={row?.total ?? 1} size={12} inverted={selected || full} />
        </span>
      ) : (
        <span className={`flex h-6 items-center gap-1.5 rounded-full pr-2.5 pl-1.5 text-[13px] leading-none font-bold whitespace-nowrap shadow-[0_1px_5px_rgb(10_37_64/0.4)] transition-transform group-hover:scale-110 ${tone}`}>
          <OpenDonut open={row?.open ?? 0} total={row?.total ?? 1} size={14} inverted={selected || full} />
          <span className="pt-0.5 tabular-nums">
            {mode === 'named' && <span className="mr-1.5 font-semibold">{shortName(lot)}</span>}
            {row ? (full ? 'Full' : `${row.open}${mode === 'named' ? ' open' : ''}`) : '–'}
          </span>
        </span>
      )}
    </button>
  )
})

/* ---- Spaces in the selected lot ------------------------------------------ */

interface StallButtonsProps {
  lot: Lot
  level: number
  selected?: Space
  onSelect(space: Space): void
}

const DIRECTIONS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
}

/** The nearest space that lies roughly in the direction of an arrow key. */
function neighbor(spaces: Space[], from: Space, { x: dx, y: dy }: Point): Space | undefined {
  let best: { space: Space; cost: number } | undefined
  for (const space of spaces) {
    const along = (space.x - from.x) * dx + (space.y - from.y) * dy
    const across = Math.abs((space.x - from.x) * dy) + Math.abs((space.y - from.y) * dx)
    if (space === from || along < 1 || across > along) continue
    const cost = along + across * 2
    if (!best || cost < best.cost) best = { space, cost }
  }
  return best?.space
}

/** The canvas shows the stalls; these shapes make them clickable, focusable and readable by a screen reader. */
function StallButtons({ lot, level, selected, onSelect }: StallButtonsProps) {
  const store = useStore()
  const [states, setStates] = useState(() => store.getState().lots[lot.id])
  useEffect(() => {
    const update = () => setStates(store.getState().lots[lot.id])
    update()
    return store.subscribe(update)
  }, [store, lot.id])

  const shown = states.filter((s) => s.space.lotId === lot.id && (lot.levels.length === 1 || s.space.level === level))
  const spaces = shown.map((s) => s.space)
  const [focused, setFocused] = useState<string>()
  // Only one stall is in the tab order; arrow keys reach the rest.
  const entry = [focused, selected?.id].find((id) => spaces.some((s) => s.id === id)) ?? spaces[0]?.id

  const onKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
    const from = spaces.find((s) => s.id === (e.target as Element).getAttribute('data-space'))
    if (!from) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(from)
    }
    const next = DIRECTIONS[e.key] && neighbor(spaces, from, DIRECTIONS[e.key])
    if (!next) return
    e.preventDefault()
    setFocused(next.id)
    e.currentTarget.querySelector<SVGElement>(`[data-space="${next.id}"]`)?.focus()
  }

  return (
    <g onKeyDown={onKeyDown} className="pointer-events-auto">
      {shown.map((state) => (
        <StallButton key={state.space.id} state={state} selected={state.space === selected} tabbable={state.space.id === entry} onSelect={onSelect} />
      ))}
    </g>
  )
}

const StallButton = memo(function StallButton({ state: { space, status }, selected, tabbable, onSelect }: {
  state: SpaceState
  selected: boolean
  tabbable: boolean
  onSelect(space: Space): void
}) {
  return (
    <polygon
      role="button"
      tabIndex={tabbable ? 0 : -1}
      aria-label={`Space ${space.id}, ${DRIVER_STATUS[status].toLowerCase()}${space.accessible ? ', accessible' : ''}`}
      aria-pressed={selected}
      data-space={space.id}
      points={space.corners.join(' ')}
      className="stall"
      onClick={() => onSelect(space)}
    />
  )
})

/* ---- Gestures ------------------------------------------------------------ */

const DRAG_FROM = 5

/** Drag to pan, wheel or pinch to zoom. */
function useMapGestures(frame: RefObject<HTMLElement | null>, view: RefObject<View>, size: RefObject<Size>, move: (view: View) => void) {
  const pointers = useRef(new Map<number, Point>())
  const start = useRef<Point>(undefined)
  const dragged = useRef(false)
  const latestMove = useRef(move)
  useLayoutEffect(() => { latestMove.current = move })

  // React listens for wheel events passively, which would let the page scroll too.
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const box = el.getBoundingClientRect()
      const lines = e.deltaMode === 1 ? 16 : 1
      const factor = Math.exp(-e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0016))
      latestMove.current(zoomAt(view.current, factor, { x: e.clientX - box.left, y: e.clientY - box.top }, size.current))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [frame, view, size])

  const release = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
  }

  return {
    onPointerDown(e: React.PointerEvent) {
      if (e.button !== 0) return
      if (pointers.current.size === 0) {
        dragged.current = false
        start.current = { x: e.clientX, y: e.clientY }
      }
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    },
    onPointerMove(e: React.PointerEvent) {
      const last = pointers.current.get(e.pointerId)
      if (!last) return
      if (e.pointerType === 'mouse' && !e.buttons) return release(e)
      const now = { x: e.clientX, y: e.clientY }
      if (!dragged.current) {
        if (pointers.current.size === 1 && Math.hypot(now.x - start.current!.x, now.y - start.current!.y) < DRAG_FROM) return
        dragged.current = true
      }
      // Captured only once it is a drag, so plain clicks still reach pins and spaces.
      if (!frame.current!.hasPointerCapture(e.pointerId)) frame.current!.setPointerCapture(e.pointerId)
      const v = view.current
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1]
      pointers.current.set(e.pointerId, now)
      if (!other) return latestMove.current({ ...v, x: v.x - (now.x - last.x) / v.k, y: v.y - (now.y - last.y) / v.k })

      const box = frame.current!.getBoundingClientRect()
      const middle = (a: Point) => ({ x: (a.x + other.x) / 2 - box.left, y: (a.y + other.y) / 2 - box.top })
      const spread = (a: Point) => Math.max(Math.hypot(a.x - other.x, a.y - other.y), 10)
      const [from, to] = [middle(last), middle(now)]
      const zoomed = zoomAt(v, spread(now) / spread(last), to, size.current)
      latestMove.current({ ...zoomed, x: zoomed.x - (to.x - from.x) / zoomed.k, y: zoomed.y - (to.y - from.y) / zoomed.k })
    },
    onPointerUp: release,
    onPointerCancel: release,
    /** A drag that ends on a pin or a space must not also select it. */
    onClickCapture(e: React.MouseEvent) {
      if (dragged.current) e.stopPropagation()
      dragged.current = false
    },
  }
}
