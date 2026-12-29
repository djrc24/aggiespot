import { describe, expect, test } from 'vitest'
import { LOTS, lotOf } from '@/domain/campus'
import { PERMITS, permitCovers } from '@/domain/permits'

const NOON = 12
const EVENING = 17
const covers = (permit: Parameters<typeof permitCovers>[0], id: string, hour = NOON) => permitCovers(permit, lotOf(id), hour)

describe('permitCovers', () => {
  test('without a permit chosen every lot is shown', () => {
    expect(LOTS.every((lot) => permitCovers('any', lot, NOON))).toBe(true)
  })

  test('surface permits cover main campus lots, not the deck or Park & Ride', () => {
    expect(covers('surface', '22')).toBe(true)
    expect(covers('surface', '50')).toBe(true)
    expect(covers('surface', 'DECK')).toBe(false)
    expect(covers('surface', '65')).toBe(false)
    expect(covers('surface', 'A4')).toBe(false)
  })

  test('deck permits cover only the deck', () => {
    expect(LOTS.filter((lot) => permitCovers('deck', lot, NOON)).map((l) => l.id)).toEqual(['DECK'])
  })

  test('Park & Ride covers Lots 65 and A4, plus main campus lots from 3 pm to 7 am', () => {
    expect(LOTS.filter((lot) => permitCovers('parkride', lot, NOON)).map((l) => l.id)).toEqual(['65', 'A4'])
    expect(covers('parkride', '22', 14)).toBe(false)
    expect(covers('parkride', '22', 15)).toBe(true)
    expect(covers('parkride', '22', 6)).toBe(true)
    expect(covers('parkride', '22', 7)).toBe(false)
    expect(covers('parkride', 'DECK', EVENING)).toBe(false)
  })

  test('evening permits start at 3 pm', () => {
    expect(covers('evening', '22', 14)).toBe(false)
    expect(covers('evening', '22', EVENING)).toBe(true)
  })

  test('visitors can pay by the hour in the deck, the Obermeyer lot and the Student Center lot', () => {
    expect(LOTS.filter((lot) => permitCovers('visitor', lot, NOON)).map((l) => l.id)).toEqual(['DECK', '22', '42'])
  })

  test('every permit has a label', () => {
    expect(PERMITS.map((p) => p.id)).toEqual(['any', 'surface', 'deck', 'parkride', 'evening', 'visitor'])
  })
})
