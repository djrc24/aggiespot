/** "22", "A3" or "DECK". Lots 50 and 51 share one entry, "50". */
export type LotId = string

/** Meters on the campus map. x runs east, y runs south, like the screen. */
export interface Point {
  x: number
  y: number
}

export interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * One parking space and the sensor installed in it. This is fixed site data:
 * nothing here changes while the app runs. x and y are the center of the stall.
 */
export interface Space extends Point {
  id: string
  number: number
  lotId: LotId
  /** Floor of the deck. Surface lots are all level 1. */
  level: number
  sensorId: string
  /** Field the sensor reads with no car nearby, recorded at calibration. */
  baselineUt: number
  accessible: boolean
  /** x, y pairs. The first two corners are the closed end, where a car's nose goes. */
  corners: number[]
  /** Which way a parked car points, in radians. */
  heading: number
  /** Meters to the building the lot serves. */
  distance: number
  /** 0 for the closest space in the lot, 1 for the farthest. */
  farness: number
}

export type SpaceStatus = 'available' | 'occupied' | 'offline'

/** Somewhere a driver might be headed. */
export interface Place extends Point {
  name: string
  /** Name used in links. */
  slug: string
  /** Other names people search for. */
  aliases: string[]
}

export interface Lot {
  id: LotId
  /** "Lot 22" */
  name: string
  /** Where it is, in words: "Student Center". */
  place: string
  /** Names of the places it serves, closest first. */
  near: string[]
  kind: 'surface' | 'deck'
  /** Whether permits for main campus surface lots work here. */
  mainCampus: boolean
  parkAndRide: boolean
  /** Has pay-by-the-hour spaces for visitors. */
  hourly: boolean
  /** Must be cleared the night before a home football game. */
  gameDay: boolean
  levels: number[]
  capacity: number
  accessible: number
  center: Point
  bounds: Bounds
  /** Paved area as polygons of x, y pairs. */
  pavement: number[][]
}
