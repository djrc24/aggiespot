import type { PermitId } from '@/domain/permits'

/** From A&T Parking & Transportation Services, checked December 29, 2026. */
export interface Rate {
  name: string
  price: string
  works: string
  /** Shows the lots it covers on the map. */
  permit?: PermitId
}

export const AUDIENCES: { label: string; note: string; rates: Rate[] }[] = [
  {
    label: 'Students',
    note: 'You need 30 or more completed credit hours to buy a permit, and each student can register one vehicle. First-year students who live on campus can’t park on campus, but the Dean of Students office can grant exemptions.',
    rates: [
      { name: 'Student', price: '$242 a year', works: 'Student and general spaces in main campus surface lots', permit: 'surface' },
      { name: 'Semester', price: '$150 a semester', works: 'Same lots as the Student permit, for fall or spring', permit: 'surface' },
      { name: 'Park & Ride', price: '$125 a year', works: 'Lot 65 and Lot A4 any time, plus main campus surface lots from 3 pm to 7 am', permit: 'parkride' },
      { name: 'Parking Deck', price: '$242 a year', works: 'Obermeyer Parking Deck only', permit: 'deck' },
      { name: 'Evening', price: '$124 a term', works: 'Main campus lots after 3 pm', permit: 'evening' },
      { name: 'Summer', price: '$50 a term', works: 'Summer session I or II' },
    ],
  },
  {
    label: 'Faculty & staff',
    note: 'Employee permits run from July 1 to June 30. Reserved spaces are sold in person at the parking office when there are any left.',
    rates: [
      { name: 'Surface lot', price: '$278 a year', works: 'Faculty, staff and general spaces on campus', permit: 'surface' },
      { name: 'Parking Deck', price: '$325 a year', works: 'Obermeyer Parking Deck only', permit: 'deck' },
      { name: 'Park & Ride', price: '$150 a year', works: 'Lot 65 and Lot A4 any time, plus main campus lots from 3 pm to 7 am', permit: 'parkride' },
      { name: 'Evening', price: '$144 a year', works: 'Main campus lots after 3 pm', permit: 'evening' },
      { name: 'Second vehicle', price: '$113 a year', works: 'Faculty, staff and general spaces on campus' },
      { name: 'Reserved surface space', price: '$550 a year', works: 'One specific space on campus' },
      { name: 'Reserved deck space', price: '$400 a year', works: 'One specific space in the deck' },
    ],
  },
  {
    label: 'Visitors',
    note: 'Anyone who isn’t a student or employee can pay by the hour or buy a permit for the day.',
    rates: [
      { name: 'Parking Deck', price: '$1 per hour', works: 'Obermeyer Parking Deck, never more than $6 a day', permit: 'deck' },
      { name: 'Metered spaces', price: '$1 per hour', works: 'Obermeyer lot (Lot 42) and Student Center lot (Lot 22), paid with the ParkMobile app', permit: 'visitor' },
      { name: 'Day permit', price: '$6 a day', works: 'The day you buy it' },
    ],
  },
]

export const LINKS = {
  portal: 'https://ncat.t2hosted.com/Account/Portal',
  parkMobile: 'https://parkmobile.io/',
  shuttle: 'https://passiogo.com/',
}
