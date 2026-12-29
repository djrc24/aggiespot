import type { SensorFeed } from '@/feed/SensorFeed'
import { applyMessages, initialState, type ParkingState } from './parkingState'

export interface ParkingStore {
  getState(): ParkingState
  subscribe(listener: () => void): () => void
  /** Opens the sensor feed. */
  resume(): void
  /** Closes the sensor feed and holds the last known state. */
  pause(): void
}

/** The single source of truth: one feed in, every page out. */
export function createParkingStore(feed: SensorFeed): ParkingStore {
  let state = initialState()
  let disconnect: (() => void) | null = null
  const listeners = new Set<() => void>()

  const set = (next: ParkingState) => {
    if (next === state) return
    state = next
    listeners.forEach((listener) => listener())
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    resume() {
      if (disconnect) return
      disconnect = feed.connect((messages) => set(applyMessages(state, messages)))
      set({ ...state, live: true })
    },
    pause() {
      if (!disconnect) return
      disconnect()
      disconnect = null
      set({ ...state, live: false })
    },
  }
}
