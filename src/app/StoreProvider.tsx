import { createContext, use, useSyncExternalStore, type ReactNode } from 'react'
import type { ParkingState } from '@/store/parkingState'
import type { ParkingStore } from '@/store/parkingStore'

const StoreContext = createContext<ParkingStore | null>(null)

export function StoreProvider({ store, children }: { store: ParkingStore; children: ReactNode }) {
  return <StoreContext value={store}>{children}</StoreContext>
}

export function useStore(): ParkingStore {
  const store = use(StoreContext)
  if (!store) throw new Error('useStore must be used inside StoreProvider')
  return store
}

/** Reads a slice of the parking state and re-renders only when that slice changes. */
export function useParking<T>(select: (state: ParkingState) => T): T {
  const store = useStore()
  return useSyncExternalStore(store.subscribe, () => select(store.getState()))
}
