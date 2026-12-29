import { useMemo, useRef, useState } from 'react'
import { DETECTION_LABEL, STATUS_LABEL, StatusMark } from '@/components/status'
import { DETECTION_THRESHOLD_UT, deviationOf, vehiclePresent } from '@/domain/detection'
import { formatChange, formatField } from '@/domain/format'

const WIDTH = 720
const HEIGHT = 270
const ROAD_Y = 196
const SENSOR_X = WIDTH / 2
const RANGE = { min: 110, max: 610, step: 10 }
const BASELINE_UT = 49.4
const PEAK_UT = 26
const PLOT = { height: 150, top: 14, max: 30 }

/** How strongly a car bends the field at the sensor, falling off with distance. */
const carEffect = (carX: number) => PEAK_UT / (1 + Math.abs((carX - SENSOR_X) / 78) ** 3.2)
const plotY = (ut: number) => PLOT.height - (ut / PLOT.max) * (PLOT.height - PLOT.top)
const percent = (value: number, whole: number) => `${(value / whole) * 100}%`

/** Earth's field dips steeply into the ground at this latitude; steel gathers the lines toward it. */
function fieldLines(carX: number): string[] {
  const lines: string[] = []
  for (let base = -90; base <= WIDTH + 110; base += 25) {
    let d = ''
    for (let y = 0; y <= HEIGHT; y += 9) {
      const x = base + (y - ROAD_Y) * -0.42
      const pull = -(x - carX) * 0.62 * Math.exp(-(((x - carX) / 105) ** 2)) * Math.exp(-(((y - 172) / 62) ** 2))
      d += `${d ? 'L' : 'M'}${(x + pull).toFixed(1)} ${y}`
    }
    lines.push(d)
  }
  return lines
}

export function SensorDemo() {
  const [carX, setCarX] = useState(150)
  const scene = useRef<SVGSVGElement>(null)
  const grab = useRef<number | null>(null)

  // The same comparison the live system makes for every space.
  const fieldUt = BASELINE_UT + carEffect(carX)
  const status = vehiclePresent(fieldUt, BASELINE_UT) ? 'occupied' : 'available'
  const change = deviationOf(fieldUt, BASELINE_UT)

  const lines = useMemo(() => fieldLines(carX), [carX])
  const curve = useMemo(() => {
    const points = []
    for (let x = RANGE.min; x <= RANGE.max; x += 5) points.push(`${x} ${plotY(carEffect(x)).toFixed(1)}`)
    return `M${points.join('L')}`
  }, [])

  const move = (x: number) => setCarX(Math.round(Math.max(RANGE.min, Math.min(RANGE.max, x))))
  const pointerX = (e: React.PointerEvent) => {
    const box = scene.current!.getBoundingClientRect()
    return ((e.clientX - box.left) / box.width) * WIDTH
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = { ArrowRight: carX + RANGE.step, ArrowLeft: carX - RANGE.step, Home: RANGE.min, End: RANGE.max }[e.key]
    if (target === undefined) return
    e.preventDefault()
    move(target)
  }

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-white">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <svg ref={scene} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full select-none">
            <rect width={WIDTH} height={ROAD_Y} fill="#edf2f7" />
            <rect y={ROAD_Y} width={WIDTH} height={HEIGHT - ROAD_Y} fill="#2f353c" />
            <g fill="none" stroke="#6f9cc6" strokeWidth="1.5" strokeOpacity="0.75">
              {lines.map((d, i) => <path key={i} d={d} />)}
            </g>
            <rect y={ROAD_Y} width={WIDTH} height="3" fill="#596470" />
            {/* Painted ends of the parking space */}
            <rect x={SENSOR_X - 112} y={ROAD_Y - 1} width="9" height="5" fill="#fff" />
            <rect x={SENSOR_X + 103} y={ROAD_Y - 1} width="9" height="5" fill="#fff" />

            <g>
              <rect x={SENSOR_X - 15} y={ROAD_Y + 1} width="30" height="17" rx="4" fill="#fff" />
              <circle cx={SENSOR_X} cy={ROAD_Y + 9.5} r="5" fill="var(--color-gold)" />
            </g>

            <g
              role="slider"
              tabIndex={0}
              aria-label="Car position"
              aria-valuemin={RANGE.min}
              aria-valuemax={RANGE.max}
              aria-valuenow={carX}
              aria-valuetext={`${DETECTION_LABEL[status]}, ${formatChange(change)} from baseline`}
              transform={`translate(${carX} ${ROAD_Y})`}
              className="group cursor-grab touch-pan-y outline-none active:cursor-grabbing"
              onKeyDown={onKeyDown}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                grab.current = pointerX(e) - carX
              }}
              onPointerMove={(e) => grab.current !== null && move(pointerX(e) - grab.current)}
              onPointerUp={() => (grab.current = null)}
              onPointerCancel={() => (grab.current = null)}
            >
              <rect x="-104" y="-76" width="208" height="82" rx="10" fill="transparent" className="group-focus-visible:stroke-aggie group-focus-visible:stroke-2" />
              <path
                d="M-93 -13C-96 -25 -91 -33 -78 -35L-50 -39C-38 -52 -26 -60 -8 -60H16C34 -60 47 -51 59 -40L80 -36C93 -34 96 -25 94 -13Q93 -9 88 -9H-87Q-92 -9 -93 -13z"
                fill="var(--color-aggie)"
              />
              <path d="M-38 -39C-29 -49 -21 -53.500 -8 -53.500H0V-39zM6 -53.500H16C29 -53.500 39 -48 48 -39H6z" fill="#cfe0ef" />
              <path d="M88 -30Q93 -28 93 -23H86z" fill="var(--color-gold)" />
              {[-57, 58].map((x) => (
                <g key={x}>
                  <circle cx={x} cy="-13" r="14" fill="#1c242d" />
                  <circle cx={x} cy="-13" r="6.500" fill="#aeb8c2" />
                </g>
              ))}
            </g>
          </svg>

          {/* Shares the scene's horizontal scale, so the dot always sits below the car. */}
          <div className="relative border-t border-line">
            <svg viewBox={`0 0 ${WIDTH} ${PLOT.height}`} className="block w-full" aria-hidden>
              {[10, 20].map((ut) => <line key={ut} x1="0" x2={WIDTH} y1={plotY(ut)} y2={plotY(ut)} stroke="#e4e9ed" />)}
              <line x1={carX} x2={carX} y1="0" y2={PLOT.height} stroke="#b9c3cd" />
              <line x1="0" x2={WIDTH} y1={plotY(DETECTION_THRESHOLD_UT)} y2={plotY(DETECTION_THRESHOLD_UT)} stroke="var(--color-body)" strokeWidth="1.5" strokeDasharray="6 4" />
              <path d={curve} fill="none" stroke="var(--color-aggie)" strokeWidth="2.5" strokeLinejoin="round" />
              <circle cx={carX} cy={plotY(change)} r="7.500" fill={`var(--color-${status})`} stroke="#fff" strokeWidth="2.5" />
            </svg>
            <span className="absolute left-3 text-[13px] text-muted" style={{ top: 8 }}>Change from baseline</span>
            <span
              className="absolute right-3 -translate-y-full pb-0.5 text-[13px] text-body"
              style={{ top: percent(plotY(DETECTION_THRESHOLD_UT), PLOT.height) }}
            >
              Threshold {DETECTION_THRESHOLD_UT} µT
            </span>
          </div>
        </div>

        <div className="border-t border-line p-5 lg:border-t-0 lg:border-l">
          <p className="text-[15px] leading-relaxed text-body">
            Drag the car over the gold sensor, or focus it and use the arrow keys.
          </p>
          <div data-testid="demo-result" aria-live="polite" className="mt-4 text-xl leading-tight font-extrabold">
            {DETECTION_LABEL[status]}
          </div>
          <p className="mt-2 flex items-center gap-2 text-[15px] text-body">
            <StatusMark kind={status} /> Space shows as {STATUS_LABEL[status].toLowerCase()}
          </p>
          <dl className="mt-5 divide-y divide-line border-y border-line text-[15px] [&>div]:flex [&>div]:justify-between [&>div]:py-2 [&_dd]:font-semibold [&_dd]:tabular-nums [&_dt]:text-muted">
            <div><dt>Reading</dt><dd>{formatField(fieldUt)}</dd></div>
            <div><dt>Baseline</dt><dd>{formatField(BASELINE_UT)}</dd></div>
            <div><dt>Change</dt><dd>{formatChange(change)}</dd></div>
            <div><dt>Threshold</dt><dd>{formatField(DETECTION_THRESHOLD_UT)}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  )
}
