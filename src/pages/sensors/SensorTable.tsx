import { ArrowDown, ArrowUp, MapPin, Wifi, WifiOff } from 'lucide-react'
import { hrefFor } from '@/app/router'
import { DeviationGauge } from '@/components/DeviationGauge'
import { DETECTION_LABEL, StatusMark } from '@/components/status'
import { lotOf } from '@/domain/campus'
import { deviationOf } from '@/domain/detection'
import { formatChange, formatClock, formatField } from '@/domain/format'
import type { SpaceState } from '@/store/parkingState'

export type SortKey = 'sensor' | 'change' | 'updated'
export interface Sort {
  key: SortKey
  descending: boolean
}

const SORT_VALUE: Record<SortKey, (s: SpaceState) => number> = {
  sensor: (s) => Number(s.space.sensorId.slice(4)),
  change: (s) => Math.abs(deviationOf(s.fieldUt, s.space.baselineUt)),
  updated: (s) => s.updatedAt,
}

export function sortSensors(sensors: SpaceState[], { key, descending }: Sort): SpaceState[] {
  const value = SORT_VALUE[key]
  return [...sensors].sort((a, b) => (descending ? value(b) - value(a) : value(a) - value(b)))
}

interface SensorTableProps {
  sensors: SpaceState[]
  sort: Sort
  onSort(sort: Sort): void
}

/** A table on wide screens; each row folds into a compact block on phones. */
export function SensorTable({ sensors, sort, onSort }: SensorTableProps) {
  const header = (key: SortKey, label: string) => {
    const active = sort.key === key
    const Arrow = sort.descending ? ArrowDown : ArrowUp
    return (
      <th scope="col" aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'} className="px-3 py-2.5 whitespace-nowrap">
        <button
          type="button"
          onClick={() => onSort({ key, descending: active ? !sort.descending : key !== 'sensor' })}
          className="flex items-center gap-1 font-semibold hover:text-ink"
        >
          {label}
          <Arrow className={`size-3.5 ${active ? '' : 'opacity-0'}`} aria-hidden />
        </button>
      </th>
    )
  }

  return (
    <table className="w-full text-left text-[15px] max-lg:block">
      <thead className="border-b border-line text-sm text-muted max-lg:sr-only">
        <tr>
          {header('sensor', 'Sensor ID')}
          <th scope="col" className="px-3 py-2.5 font-semibold">Space</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Connection</th>
          <th scope="col" className="px-3 py-2.5 font-semibold">Detection</th>
          {header('change', 'Last reading')}
          {header('updated', 'Last updated')}
          <th scope="col" className="w-14"><span className="sr-only">Map</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line max-lg:block">
        {sensors.map((state) => <SensorRow key={state.space.sensorId} state={state} />)}
      </tbody>
    </table>
  )
}

function SensorRow({ state: { space, status, fieldUt, updatedAt } }: { state: SpaceState }) {
  const offline = status === 'offline'
  return (
    <tr className="transition-colors hover:bg-aggie/3 max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-x-4 max-lg:gap-y-1.5 max-lg:px-4 max-lg:py-3.5 lg:[&>td]:px-3 lg:[&>td]:py-2.5">
      <td className="font-bold text-ink tabular-nums max-lg:text-base">{space.sensorId}</td>
      <td className="max-lg:order-3 max-lg:col-span-2 max-lg:text-sm">
        <span className="font-semibold whitespace-nowrap">{space.id}</span>{' '}
        <span className="text-muted lg:block lg:max-w-44 lg:truncate lg:text-sm">{lotOf(space.lotId).place}</span>
      </td>
      <td className="max-lg:order-2">
        <span className={`flex items-center gap-1.5 ${offline ? 'font-semibold text-ink' : 'text-body'}`}>
          {offline ? <WifiOff className="size-4 text-offline" aria-hidden /> : <Wifi className="size-4 text-aggie" aria-hidden />}
          {offline ? 'Offline' : 'Online'}
        </span>
      </td>
      <td className="max-lg:order-4 max-lg:col-span-2">
        <span className="flex items-center gap-2 whitespace-nowrap">
          <StatusMark kind={status} />
          {DETECTION_LABEL[status]}
        </span>
      </td>
      <td className="max-lg:order-5">
        <span className="flex items-center gap-3">
          <span className={`shrink-0 tabular-nums whitespace-nowrap xl:w-36 ${offline ? 'text-muted' : ''}`}>
            {formatField(fieldUt)}{' '}
            <span className="text-sm text-muted">{formatChange(deviationOf(fieldUt, space.baselineUt)).replace(' µT', '')}</span>
          </span>
          <span className="w-20 max-lg:flex-1 lg:max-xl:hidden"><DeviationGauge fieldUt={fieldUt} baselineUt={space.baselineUt} status={status} /></span>
        </span>
      </td>
      <td className="whitespace-nowrap text-body tabular-nums max-lg:order-6 max-lg:self-center max-lg:text-sm">{formatClock(updatedAt)}</td>
      <td className="max-lg:order-7 max-lg:col-span-2">
        <a
          href={hrefFor('map', { space: space.id })}
          aria-label={`Show ${space.id} on the map`}
          title="Show on map"
          className="inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-aggie hover:bg-aggie/8 max-lg:py-1 lg:grid lg:size-8 lg:place-items-center"
        >
          <MapPin className="size-4" aria-hidden />
          <span className="lg:hidden">Show on map</span>
        </a>
      </td>
    </tr>
  )
}
