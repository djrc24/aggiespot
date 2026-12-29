import { Car, Check, Wifi, WifiOff, type LucideIcon } from 'lucide-react'
import type { SpaceStatus } from '@/domain/types'
import type { ActivityKind } from '@/store/parkingState'

export const STATUS_LABEL: Record<SpaceStatus, string> = {
  available: 'Available',
  occupied: 'Occupied',
  offline: 'Sensor offline',
}

/** The same three states in a driver's words. */
export const DRIVER_STATUS: Record<SpaceStatus, string> = {
  available: 'Open',
  occupied: 'Taken',
  offline: 'No live data',
}

/** What the magnetometer tells us, in words. */
export const DETECTION_LABEL: Record<SpaceStatus, string> = {
  available: 'No vehicle detected',
  occupied: 'Vehicle detected',
  offline: 'Unknown while offline',
}

const MARKS: Record<ActivityKind, { Icon: LucideIcon; color: string }> = {
  available: { Icon: Check, color: 'bg-available text-[#08301b]' },
  occupied: { Icon: Car, color: 'bg-occupied text-white' },
  offline: { Icon: WifiOff, color: 'bg-offline text-white' },
  reconnected: { Icon: Wifi, color: 'bg-aggie text-white' },
}

/** Color plus icon, so status never depends on color alone. */
export function StatusMark({ kind, className = '' }: { kind: ActivityKind; className?: string }) {
  const { Icon, color } = MARKS[kind]
  return (
    <span className={`inline-grid size-[22px] shrink-0 place-items-center rounded-[5px] ${color} ${className}`} aria-hidden>
      <Icon className="size-3.5" strokeWidth={2.6} />
    </span>
  )
}
