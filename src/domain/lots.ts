import type { Lot, LotId } from './types'

type LotInfo = Pick<Lot, 'id' | 'name' | 'place' | 'near' | 'kind' | 'mainCampus' | 'parkAndRide' | 'hourly' | 'gameDay'>
type Extra = Partial<Omit<LotInfo, 'id' | 'place' | 'near'>>

const lot = (id: LotId, place: string, near: string[] = [place], extra: Extra = {}): LotInfo => ({
  id, place, near, name: `Lot ${id}`, kind: 'surface', mainCampus: true, parkAndRide: false, hourly: false, gameDay: false, ...extra,
})

const outlying = { mainCampus: false }
const gameDay = { gameDay: true }

/**
 * Lot numbers and locations from A&T's "Main Campus Map: Parking Lots".
 * Park & Ride, hourly and game-day rules are from the Parking & Transportation Services pages.
 */
export const LOT_INFO: LotInfo[] = [
  lot('DECK', '102 N. Laurel St.', ['Obermeyer Parking Deck'], { name: 'Obermeyer Parking Deck', kind: 'deck', mainCampus: false, hourly: true, gameDay: true }),
  lot('1', 'Williams Dining Hall'),
  lot('3', 'Benbow Hall'),
  lot('4', 'Bluford Library'),
  lot('5', 'Brown Hall'),
  lot('7', 'Carver Hall', ['Carver Hall', 'Ward Hall']),
  lot('9', 'Craig Hall', ['Craig Hall', 'Merrick Hall'], gameDay),
  lot('10', 'DeHuguley Building', undefined, gameDay),
  lot('11', 'Dowdy Building'),
  lot('12', 'Dowdy Building'),
  lot('13', 'General Classroom Building', ['General Classroom Building', 'Campbell Hall', 'Crosby Hall'], gameDay),
  lot('14', 'Harrison Auditorium'),
  lot('15', 'Hines Hall'),
  lot('16', 'McNair Hall', ['McNair Hall', 'Gibbs Hall', 'Hodgin Hall']),
  lot('17', 'Alumni-Foundation Event Center', ['Alumni-Foundation Event Center', 'Child Development Lab']),
  lot('19', 'Moore Gym', ['Moore Gym', 'Aggie Dome']),
  lot('20', 'Haley Hall'),
  lot('21', 'Noble Hall', ['Noble Hall', 'Frazier Hall']),
  lot('22', 'Student Center', ['Student Center', 'Barnes Hall', 'Marteena Hall', 'Price Hall'], { hourly: true, gameDay: true }),
  lot('23', 'Proctor Hall'),
  lot('26', 'Webb Hall'),
  lot('27', '1020 Wendover Building', undefined, outlying),
  lot('29', 'DeHuguley Annex'),
  lot('30', 'Aggie Suites'),
  lot('31', 'Aggie Suites'),
  lot('32', 'Aggie Village'),
  lot('33', 'Barbee Hall', ['Barbee Hall', 'Vanstory Hall', 'Coltrane Hall']),
  lot('34', 'Bluford Library'),
  lot('35', 'C.H. Moore Agricultural Research Station'),
  lot('36', 'C.H. Moore Agricultural Research Station'),
  lot('37', 'Martin Engineering Complex', ['Martin Engineering Research and Innovation Complex']),
  lot('38', 'Laurel Street', ['Cooper Hall', 'Price Hall'], gameDay),
  lot('39', 'Blount Student Health Center'),
  lot('41', 'Speight Hall'),
  lot('42', 'Obermeyer', ['Obermeyer Parking Deck'], { hourly: true }),
  lot('43', 'Pride Hall'),
  lot('45', 'Dudley Building'),
  lot('47', 'Aggie Terrace'),
  lot('50', 'Bluford Residence Hall', undefined, { name: 'Lots 50 & 51' }),
  lot('65', 'War Memorial Stadium', undefined, { ...outlying, parkAndRide: true }),
  lot('A3', 'Truist Stadium, front', ['Truist Stadium'], { ...outlying, gameDay: true }),
  lot('A4', 'Truist Stadium, rear', ['Truist Stadium'], { ...outlying, parkAndRide: true, gameDay: true }),
]
