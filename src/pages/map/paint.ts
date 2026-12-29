import basemap from '@/domain/data/basemap.json'
import { LOTS, PLACES } from '@/domain/campus'
import { INSET } from '@/domain/geo'
import type { Lot, LotId, Space, SpaceStatus } from '@/domain/types'
import type { Activity, SpaceState } from '@/store/parkingState'
import { canReuse, SPARE, type Frame } from './mapView'

/**
 * Draws the campus and every parking space on a canvas. Shapes are built once
 * as Path2D objects in meters, so a frame only sets the camera and fills them.
 */

export interface Scene extends Frame {
  /** The camera is on the move, so speed matters more than sharpness. */
  moving: boolean
  now: number
  lots: Record<LotId, SpaceState[]>
  /** Deck level to show. */
  level: number
  selectedLot?: LotId
  selectedSpace?: Space
  hoveredLot?: LotId
  /** Already labeled by its own marker. */
  destination?: string
  /** Lots the driver can use. The rest are faded. */
  covered: ReadonlySet<LotId>
  /** Changes from the last moment or two, shown as rings. */
  recent: Activity[]
  spaceOf(id: string): Space | undefined
  animate: boolean
}

const COLOR = {
  ground: '#eceeec',
  campus: '#e0e8dc',
  grass: '#d3e0cb',
  field: '#c0d6b5',
  woods: '#cbdac3',
  court: '#cdd6dc',
  diamond: '#ddd3bb',
  stream: '#b4cddd',
  rail: '#b9bfc4',
  roadEdge: '#cfd5d9',
  road: '#ffffff',
  service: '#f3f4f5',
  path: '#f8f8f5',
  building: '#d9dcde',
  campusBuilding: '#c3cbd4',
  campusBuildingEdge: '#a3aeb9',
  asphalt: '#3a424b',
  lotEdge: '#004684',
  available: '#35b36f',
  occupied: '#e0474c',
  occupiedEdge: '#a92a30',
  offline: '#7d8690',
  accessible: '#1767ab',
  gold: '#fdb927',
  text: '#33404d',
  street: '#66727d',
}

const FONT = '"Overpass Variable", system-ui, sans-serif'

/* ---- Base map ---------------------------------------------------------- */

const line = (path: Path2D, p: number[], from = 0) => {
  path.moveTo(p[from], p[from + 1])
  for (let i = from + 2; i < p.length; i += 2) path.lineTo(p[i], p[i + 1])
}
const shape = (path: Path2D, p: number[], from = 0) => {
  line(path, p, from)
  path.closePath()
}
const collect = (items: number[][], draw: typeof line, from = 0) => {
  const path = new Path2D()
  for (const item of items) draw(path, item, from)
  return path
}

/** Road widths in meters, by class: motorway, primary, secondary, tertiary, residential, service, ramp. */
const ROAD_WIDTH = [22, 15, 12, 11, 8, 4.6, 7]

function buildBase() {
  const { greens, roads, buildings } = basemap
  const kind = (items: number[][], ...values: number[]) => items.filter((item) => values.includes(item[0]))
  return {
    campus: collect(basemap.campus, shape),
    greens: [COLOR.grass, COLOR.field, COLOR.woods, COLOR.court, COLOR.diamond].map((color, i) => ({ color, path: collect(kind(greens, i), shape, 1) })),
    streams: collect(basemap.streams, line),
    rails: collect(basemap.rails, line),
    roads: ROAD_WIDTH.map((width, i) => ({ width, path: collect(kind(roads, i), line, 1) })),
    paths: collect(basemap.paths, line),
    buildings: collect(kind(buildings, 0), shape, 1),
    campusBuildings: collect(kind(buildings, 1), shape, 1),
    inset: {
      roads: ROAD_WIDTH.map((width, i) => ({ width, path: collect(kind(roads, i + 10), line, 1) })),
      buildings: collect(kind(buildings, 2), shape, 1),
      campusBuildings: collect(kind(buildings, 3), shape, 1),
    },
  }
}
let base: ReturnType<typeof buildBase> | undefined

type RoadLayer = { width: number; path: Path2D }

function paintRoads(ctx: CanvasRenderingContext2D, roads: RoadLayer[], k: number) {
  const major = roads.map((road, i) => ({ ...road, service: i === 5 })).reverse()
  // Never thinner than a hairline, so the street grid still reads from far out.
  const width = (road: RoadLayer) => Math.max(road.width, 1.6 / k)
  ctx.strokeStyle = COLOR.roadEdge
  for (const road of major) {
    if (road.service && k < 1) continue
    ctx.lineWidth = width(road) + 2 / k
    ctx.stroke(road.path)
  }
  for (const road of major) {
    ctx.strokeStyle = road.service ? COLOR.service : COLOR.road
    ctx.lineWidth = width(road)
    ctx.stroke(road.path)
  }
}

function paintBase(ctx: CanvasRenderingContext2D, k: number) {
  base ??= buildBase()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.fillStyle = COLOR.campus
  ctx.fill(base.campus)
  for (const { color, path } of base.greens) {
    ctx.fillStyle = color
    ctx.fill(path)
  }
  ctx.strokeStyle = COLOR.stream
  ctx.lineWidth = Math.max(3, 1.2 / k)
  ctx.stroke(base.streams)
  if (k > 0.9) {
    ctx.strokeStyle = COLOR.path
    ctx.lineWidth = 2
    ctx.stroke(base.paths)
  }
  ctx.strokeStyle = COLOR.rail
  ctx.lineWidth = Math.max(1.6, 1 / k)
  ctx.stroke(base.rails)
  paintRoads(ctx, base.roads, k)
  ctx.fillStyle = COLOR.building
  ctx.fill(base.buildings)
  paintCampusBuildings(ctx, base.campusBuildings, k)

  // The inset: a window onto Lot 27, which is too far north to draw in place.
  ctx.save()
  ctx.beginPath()
  ctx.arc(INSET.x, INSET.y, INSET.r, 0, Math.PI * 2)
  ctx.fillStyle = COLOR.ground
  ctx.fill()
  ctx.save()
  ctx.clip()
  paintRoads(ctx, base.inset.roads, k)
  ctx.fillStyle = COLOR.building
  ctx.fill(base.inset.buildings)
  paintCampusBuildings(ctx, base.inset.campusBuildings, k)
  ctx.restore()
  ctx.strokeStyle = '#8b98a5'
  ctx.lineWidth = 2 / k
  ctx.stroke()
  ctx.restore()
}

/**
 * Streets and buildings take most of the drawing time and never change, so they
 * are drawn once to a spare canvas and copied into each frame.
 */
let backdrop: (Frame & { canvas: HTMLCanvasElement }) | undefined

function paintBackdrop(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, size, dpr } = scene
  if (!backdrop || !canReuse(backdrop, scene, scene.moving)) {
    const canvas = backdrop?.canvas ?? document.createElement('canvas')
    canvas.width = Math.round(size.width * SPARE * dpr)
    canvas.height = Math.round(size.height * SPARE * dpr)
    const base = canvas.getContext('2d', { alpha: false })!
    base.fillStyle = COLOR.ground
    base.fillRect(0, 0, canvas.width, canvas.height)
    const scale = view.k * dpr
    base.setTransform(scale, 0, 0, scale, canvas.width / 2 - view.x * scale, canvas.height / 2 - view.y * scale)
    paintBase(base, view.k)
    backdrop = { canvas, view, size, dpr }
  }
  const { canvas, view: drawn } = backdrop
  const stretch = view.k / drawn.k
  const [width, height] = [canvas.width * stretch, canvas.height * stretch]
  const left = (size.width / 2 + (drawn.x - view.x) * view.k) * dpr - width / 2
  const top = (size.height / 2 + (drawn.y - view.y) * view.k) * dpr - height / 2
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // Whole pixels keep an unstretched copy sharp.
  if (stretch === 1) ctx.drawImage(canvas, Math.round(left), Math.round(top))
  else ctx.drawImage(canvas, left, top, width, height)
}

function paintCampusBuildings(ctx: CanvasRenderingContext2D, path: Path2D, k: number) {
  ctx.fillStyle = COLOR.campusBuilding
  ctx.fill(path)
  ctx.strokeStyle = COLOR.campusBuildingEdge
  ctx.lineWidth = 1 / k
  ctx.stroke(path)
}

/* ---- Parking ----------------------------------------------------------- */

const pavements = new Map<LotId, Path2D>()
function pavementOf(lot: Lot): Path2D {
  let path = pavements.get(lot.id)
  if (!path) pavements.set(lot.id, (path = collect(lot.pavement, shape)))
  return path
}

type StallPaths = Record<SpaceStatus, Path2D> & { stripes: Path2D }
/** Rebuilt only for lots that changed: the store replaces a lot's array when one of its spaces changes. */
const stallPaths = new WeakMap<SpaceState[], Map<number, StallPaths>>()

function stallsOf(states: SpaceState[], level: number): StallPaths {
  let byLevel = stallPaths.get(states)
  if (!byLevel) stallPaths.set(states, (byLevel = new Map()))
  let paths = byLevel.get(level)
  if (!paths) {
    paths = { available: new Path2D(), occupied: new Path2D(), offline: new Path2D(), stripes: new Path2D() }
    for (const { space, status } of states) {
      if (space.level !== level) continue
      const c = space.corners
      shape(paths[status], c)
      paths.stripes.moveTo(c[6], c[7])
      paths.stripes.lineTo(c[0], c[1])
      paths.stripes.lineTo(c[2], c[3])
      paths.stripes.lineTo(c[4], c[5])
    }
    byLevel.set(level, paths)
  }
  return paths
}

/** Three bodies seen from above, nose up. Shape varies, color never does: red always means taken. */
const CARS = [
  {
    body: 'M-6 -20.7Q0 -22.3 6 -20.7Q8.4 -19.7 8.6 -14.700V15.3Q8.4 19.7 6 20.3Q0 21.3 -6 20.3Q-8.4 19.7 -8.6 15.3V-14.700Q-8.4 -19.7 -6 -20.7z',
    glass: 'M-6.8 -8.700Q0 -12.1 6.8 -8.700L5.6 -3.100Q0 -4.700 -5.6 -3.100zM-5.6 10.9Q0 12.1 5.6 10.9L6.6 14.9Q0 16.9 -6.6 14.9z',
  },
  {
    body: 'M-6.4 -20.7Q0 -21.9 6.4 -20.7Q8.8 -19.7 9 -15.200V16.3Q8.8 20.3 6.6 20.7H-6.6Q-8.8 20.3 -9 16.3V-15.200Q-8.8 -19.7 -6.4 -20.7z',
    glass: 'M-7.2 -9.700Q0 -12.700 7.2 -9.700L6 -4.700Q0 -6.100 -6 -4.700zM-6 15.3H6L6.8 18.5H-6.8z',
  },
  {
    body: 'M-6.4 -20.7Q0 -21.9 6.4 -20.7Q8.8 -19.7 9 -15.200V19.3Q9 20.7 7.6 20.7H-7.6Q-9 20.7 -9 19.3V-15.200Q-8.8 -19.7 -6.4 -20.7z',
    glass: 'M-7.2 -10.700Q0 -13.700 7.2 -10.700L6 -5.700Q0 -7.100 -6 -5.700zM-6 0.900H6V2.900H-6zM-6.8 5.300H6.8V18.7H-6.8z',
  },
]
/** The car drawings are 42 units long; a real car is about 4.3 m. */
const CAR_SCALE = 0.103
let carPaths: { body: Path2D; glass: Path2D }[] | undefined

const MOVE_MS = 900

function paintCar(ctx: CanvasRenderingContext2D, { space, status, since }: SpaceState, { now, animate }: Scene) {
  carPaths ??= CARS.map((car) => ({ body: new Path2D(car.body), glass: new Path2D(car.glass) }))
  const age = animate ? (now - since) / MOVE_MS : 1
  if (status !== 'occupied' && (status !== 'available' || age >= 1)) return
  // Cars pull in from the aisle when they arrive and back out when they leave.
  const eased = age >= 1 ? 1 : 1 - (1 - Math.max(age, 0)) ** 3
  const out = status === 'occupied' ? 1 - eased : eased
  const car = carPaths[(space.number * 7) % 5 % carPaths.length]
  ctx.save()
  ctx.globalAlpha *= 1 - out
  ctx.translate(space.x - Math.cos(space.heading) * out * 5, space.y - Math.sin(space.heading) * out * 5)
  ctx.rotate(space.heading + Math.PI / 2)
  ctx.scale(CAR_SCALE, CAR_SCALE)
  ctx.fillStyle = COLOR.occupied
  ctx.fill(car.body)
  ctx.strokeStyle = COLOR.occupiedEdge
  ctx.lineWidth = 0.8
  ctx.stroke(car.body)
  ctx.fillStyle = '#46151a'
  ctx.fill(car.glass)
  ctx.restore()
}

const STRIPES_FROM = 2.6
const CARS_FROM = 3.6
const NUMBERS_FROM = 8.5

function visible({ bounds: b }: Lot, { view, size }: Scene): boolean {
  const w = size.width / view.k / 2 + 30
  const h = size.height / view.k / 2 + 30
  return b.x1 > view.x - w && b.x0 < view.x + w && b.y1 > view.y - h && b.y0 < view.y + h
}

function paintLot(ctx: CanvasRenderingContext2D, lot: Lot, scene: Scene) {
  const { k } = scene.view
  const level = lot.levels.length > 1 ? scene.level : 1
  const states = scene.lots[lot.id]
  const pavement = pavementOf(lot)
  const stalls = stallsOf(states, level)

  if (lot.id === scene.selectedLot || lot.id === scene.hoveredLot) {
    // Stroked first so the fill hides the seams between overlapping pieces.
    ctx.strokeStyle = COLOR.lotEdge
    ctx.lineWidth = (lot.id === scene.selectedLot ? 7 : 5) / k
    ctx.stroke(pavement)
  }
  ctx.globalAlpha = scene.covered.has(lot.id) ? 1 : 0.32
  ctx.fillStyle = COLOR.asphalt
  ctx.fill(pavement)

  const detailed = k >= CARS_FROM
  ctx.fillStyle = COLOR.available
  ctx.fill(stalls.available)
  ctx.save()
  ctx.globalAlpha *= detailed ? 0.22 : 0.9
  ctx.fillStyle = COLOR.occupied
  ctx.fill(stalls.occupied)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= detailed ? 0.45 : 0.8
  ctx.fillStyle = COLOR.offline
  ctx.fill(stalls.offline)
  ctx.restore()

  if (k >= STRIPES_FROM) {
    ctx.strokeStyle = 'rgb(255 255 255 / 0.85)'
    ctx.lineWidth = 0.13
    ctx.lineCap = 'butt'
    ctx.stroke(stalls.stripes)
  }
  if (detailed) {
    const w = scene.size.width / k / 2 + 4
    const h = scene.size.height / k / 2 + 4
    for (const state of states) {
      const { space } = state
      if (space.level !== level || Math.abs(space.x - scene.view.x) > w || Math.abs(space.y - scene.view.y) > h) continue
      paintCar(ctx, state, scene)
      if (state.status === 'offline') paintHatch(ctx, space)
      if (space.accessible) paintAccessible(ctx, state)
      if (state.status === 'available' && k >= NUMBERS_FROM) paintNumber(ctx, space)
    }
  }
  ctx.globalAlpha = 1
}

/** Diagonal lines mark a space we have no live data for. */
function paintHatch(ctx: CanvasRenderingContext2D, { corners: c }: Space) {
  ctx.beginPath()
  for (const t of [0.2, 0.45, 0.7]) {
    ctx.moveTo(c[0] + (c[6] - c[0]) * t, c[1] + (c[7] - c[1]) * t)
    ctx.lineTo(c[2] + (c[4] - c[2]) * (t + 0.25), c[3] + (c[5] - c[3]) * (t + 0.25))
  }
  ctx.strokeStyle = 'rgb(255 255 255 / 0.55)'
  ctx.lineWidth = 0.16
  ctx.stroke()
}

/** A point in the stall, from -1 at the closed end to 1 at the open end. */
function along({ x, y, corners: c }: Space, t: number): [number, number] {
  return [x + ((c[4] + c[6] - c[0] - c[2]) / 4) * t, y + ((c[5] + c[7] - c[1] - c[3]) / 4) * t]
}

/** Open spaces only: a number is no use to a driver once a car is parked on it. */
function paintNumber(ctx: CanvasRenderingContext2D, space: Space) {
  const [x, y] = along(space, space.accessible ? 0.62 : 0.5)
  ctx.font = `700 1.15px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#08301b'
  ctx.fillText(String(space.number), x, y + 0.07)
}

/** The wheelchair symbol from Lucide, on a 24-unit grid. */
const WHEELCHAIR = 'M17 4a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm1 15 1-7-6 1M5 8l3-3 5.5 3-2.36 3.5M4.24 14.5a5 5 0 0 0 6.88 6M13.76 17.5a5 5 0 0 0-6.88-6'
let wheelchair: Path2D | undefined

/** Sits where the paint is on an open space, and behind the car on a taken one. */
function paintAccessible(ctx: CanvasRenderingContext2D, { space, status }: SpaceState) {
  wheelchair ??= new Path2D(WHEELCHAIR)
  const [x, y] = along(space, status === 'occupied' ? 0.72 : -0.25)
  const half = status === 'occupied' ? 0.62 : 0.85
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = COLOR.accessible
  ctx.beginPath()
  ctx.roundRect(-half, -half, half * 2, half * 2, 0.2)
  ctx.fill()
  ctx.scale(half / 15, half / 15)
  ctx.translate(-12, -12)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.stroke(wheelchair)
  ctx.restore()
}

/* ---- Labels ------------------------------------------------------------ */

const LANDMARKS = new Set(['Student Center', 'Bluford Library', 'Truist Stadium', 'War Memorial Stadium', 'Dudley Building', 'Moore Gym',
  'Williams Dining Hall', 'Harrison Auditorium', 'Alumni-Foundation Event Center', 'Campus Recreation Center', 'Aggie Village'])
/** The deck's pin already says what it is. */
const PLACE_ORDER = PLACES.filter((p) => p.name !== 'Obermeyer Parking Deck').sort((a, b) => Number(LANDMARKS.has(b.name)) - Number(LANDMARKS.has(a.name)))

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Label extends Box {
  lines: string[]
  angle: number
  street: boolean
}

function wrap(name: string): string[] {
  const words = name.split(' ')
  if (name.length < 16 || words.length === 1) return [name]
  const lines = ['']
  const goal = Math.max(name.length / Math.ceil(name.length / 17), 10)
  for (const word of words) {
    const current = lines[lines.length - 1]
    if (current && current.length + word.length > goal + 3) lines.push(word)
    else lines[lines.length - 1] = current ? `${current} ${word}` : word
  }
  return lines
}

let labelCache: { key: string; labels: Label[] } = { key: '', labels: [] }

/** Chooses which names fit at this zoom without touching a pin or each other. Positions are pixels from the map's origin. */
function layoutLabels(ctx: CanvasRenderingContext2D, k: number, pins: Box[], key: string, skip?: string): Label[] {
  if (labelCache.key === key) return labelCache.labels
  const taken: Box[] = [...pins, { x: INSET.x * k, y: (INSET.y + INSET.r) * k + 18, width: 122, height: 32 }, { x: INSET.x * k, y: INSET.y * k, width: INSET.r * 2 * k, height: INSET.r * 2 * k }]
  const labels: Label[] = []
  const add = (label: Label) => {
    if (taken.some((b) => Math.abs(b.x - label.x) < (b.width + label.width) / 2 + 2 && Math.abs(b.y - label.y) < (b.height + label.height) / 2 + 1)) return
    taken.push(label)
    labels.push(label)
  }
  ctx.font = `600 12px ${FONT}`
  for (const place of PLACE_ORDER) {
    if (place.name === skip || (k < 1.05 && !LANDMARKS.has(place.name))) continue
    const lines = wrap(place.name)
    add({ lines, x: place.x * k, y: place.y * k, width: Math.max(...lines.map((l) => ctx.measureText(l).width)), height: lines.length * 14, angle: 0, street: false })
  }
  if (k >= 0.5)
    for (const [name, x, y, degrees] of basemap.streets as [string, number, number, number][]) {
      const angle = (degrees * Math.PI) / 180
      const length = ctx.measureText(name).width
      add({
        lines: [name], x: x * k, y: y * k, angle, street: true,
        width: Math.abs(Math.cos(angle)) * length + 12, height: Math.abs(Math.sin(angle)) * length + 12,
      })
    }
  labelCache = { key, labels }
  return labels
}

function paintLabels(ctx: CanvasRenderingContext2D, { view, size, destination }: Scene, pins: Box[], pinKey: string) {
  const { k } = view
  const labels = layoutLabels(ctx, k, pins, `${k.toFixed(3)}|${pinKey}`, destination)
  const [ox, oy] = [size.width / 2 - view.x * k, size.height / 2 - view.y * k]
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgb(255 255 255 / 0.9)'
  ctx.lineWidth = 3.5
  for (const { lines, x, y, angle, street } of labels) {
    const [sx, sy] = [x + ox, y + oy]
    if (sx < -90 || sy < -40 || sx > size.width + 90 || sy > size.height + 40) continue
    ctx.save()
    ctx.translate(sx, sy)
    ctx.rotate(angle)
    ctx.font = street ? `500 11.5px ${FONT}` : `600 12px ${FONT}`
    ctx.fillStyle = street ? COLOR.street : COLOR.text
    lines.forEach((text, i) => {
      const dy = (i - (lines.length - 1) / 2) * 14
      ctx.strokeText(text, 0, dy)
      ctx.fillText(text, 0, dy)
    })
    ctx.restore()
  }
  if (k >= 0.45) {
    ctx.font = `500 11.5px ${FONT}`
    ctx.fillStyle = COLOR.street
    const [x, y] = [INSET.x * k + ox, (INSET.y + INSET.r) * k + oy + 11]
    for (const [i, text] of ['0.7 mi north of the', 'Student Center'].entries()) {
      ctx.strokeText(text, x, y + i * 14)
      ctx.fillText(text, x, y + i * 14)
    }
  }
}

/* ---- Frame ------------------------------------------------------------- */

export const PULSE_MS = 1600

export function paint(ctx: CanvasRenderingContext2D, scene: Scene, pins: Box[], pinKey: string): void {
  const { view, size, dpr } = scene
  paintBackdrop(ctx, scene)

  const scale = view.k * dpr
  ctx.setTransform(scale, 0, 0, scale, (size.width / 2 - view.x * view.k) * dpr, (size.height / 2 - view.y * view.k) * dpr)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const lot of LOTS) if (visible(lot, scene)) paintLot(ctx, lot, scene)

  if (scene.selectedSpace) {
    const path = new Path2D()
    shape(path, scene.selectedSpace.corners)
    ctx.lineJoin = 'round'
    ctx.strokeStyle = COLOR.gold
    ctx.lineWidth = Math.max(4 / view.k, 0.35)
    ctx.stroke(path)
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  paintLabels(ctx, scene, pins, pinKey)
  if (scene.animate) paintPulses(ctx, scene)
}

/** A ring where a space has just opened or been taken. */
function paintPulses(ctx: CanvasRenderingContext2D, { recent, now, view, size, spaceOf, level, covered }: Scene) {
  for (const { at, kind, spaceId, lotId } of recent) {
    const t = (now - at) / PULSE_MS
    const space = spaceOf(spaceId)
    if (t < 0 || t >= 1 || !space || !covered.has(lotId) || (space.level !== level && lotId === 'DECK')) continue
    ctx.beginPath()
    ctx.arc((space.x - view.x) * view.k + size.width / 2, (space.y - view.y) * view.k + size.height / 2, 5 + t * Math.max(16, view.k * 3), 0, Math.PI * 2)
    ctx.globalAlpha = 1 - t
    ctx.lineWidth = 2.5
    ctx.strokeStyle = kind === 'available' ? COLOR.available : kind === 'occupied' ? COLOR.occupied : COLOR.offline
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}
