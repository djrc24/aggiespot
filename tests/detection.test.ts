import { describe, expect, test } from 'vitest'
import { DETECTION_THRESHOLD_UT, deviationOf, vehiclePresent } from '@/domain/detection'

describe('vehicle detection', () => {
  test('a reading near the baseline means no vehicle', () => {
    expect(vehiclePresent(49.6, 49.2)).toBe(false)
  })

  test('a reading exactly at the threshold counts as a vehicle', () => {
    expect(vehiclePresent(50 + DETECTION_THRESHOLD_UT, 50)).toBe(true)
  })

  test('steel can pull the field below the baseline, and that still counts', () => {
    expect(vehiclePresent(50 - DETECTION_THRESHOLD_UT - 1, 50)).toBe(true)
  })

  test('deviation keeps its sign', () => {
    expect(deviationOf(41.5, 50)).toBeCloseTo(-8.5)
  })
})
