import type { Lot } from './types'

/**
 * Which lots each kind of permit works in, from A&T Parking & Transportation
 * Services. Signs in a lot can still reserve rows for students or employees.
 */
export const PERMITS = [
  { id: 'any', label: 'Any permit' },
  { id: 'surface', label: 'Student, semester or employee surface' },
  { id: 'deck', label: 'Parking Deck' },
  { id: 'parkride', label: 'Park & Ride' },
  { id: 'evening', label: 'Evening' },
  { id: 'visitor', label: 'No permit (hourly)' },
] as const

export type PermitId = (typeof PERMITS)[number]['id']

export const isPermitId = (value: string | undefined): value is PermitId => PERMITS.some((p) => p.id === value)

const afterThree = (hour: number) => hour >= 15
const afterThreeUntilSeven = (hour: number) => hour >= 15 || hour < 7

export function permitCovers(permit: PermitId, lot: Lot, hour: number): boolean {
  switch (permit) {
    case 'any':
      return true
    case 'surface':
      return lot.mainCampus
    case 'deck':
      return lot.kind === 'deck'
    case 'parkride':
      return lot.parkAndRide || (lot.mainCampus && afterThreeUntilSeven(hour))
    case 'evening':
      return lot.mainCampus && afterThree(hour)
    case 'visitor':
      return lot.hourly
  }
}
