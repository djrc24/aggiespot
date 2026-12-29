/**
 * A parked car is a large piece of steel that bends Earth's magnetic field.
 * The space counts as occupied when the reading moves this far from the
 * sensor's baseline, in either direction.
 */
export const DETECTION_THRESHOLD_UT = 8

/** Signed difference between a reading and the empty-space baseline, in µT. */
export function deviationOf(fieldUt: number, baselineUt: number): number {
  return fieldUt - baselineUt
}

export function vehiclePresent(fieldUt: number, baselineUt: number): boolean {
  return Math.abs(deviationOf(fieldUt, baselineUt)) >= DETECTION_THRESHOLD_UT
}
