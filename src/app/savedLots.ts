import { useSyncExternalStore } from 'react'
import { isLotId } from '@/domain/campus'
import type { LotId } from '@/domain/types'

const KEY = 'aggiespot:saved-lots'
const listeners = new Set<() => void>()
let cache: { raw: string | null; lots: LotId[] } = { raw: null, lots: [] }

/** Storage can be blocked or hold something unexpected; either way the app just has no saved lots. */
function read(): LotId[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return cache.lots
  }
  if (raw !== cache.raw) cache = { raw, lots: (raw ?? '').split(',').filter(isLotId) }
  return cache.lots
}

function toggle(id: LotId): void {
  const lots = read()
  const next = (lots.includes(id) ? lots.filter((l) => l !== id) : [...lots, id]).join(',')
  try {
    localStorage.setItem(KEY, next)
  } catch {
    cache = { raw: cache.raw, lots: next.split(',').filter(isLotId) }
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Lots this driver has saved on this device. */
export function useSavedLots() {
  return { saved: useSyncExternalStore(subscribe, read), toggle }
}
