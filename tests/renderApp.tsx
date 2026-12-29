import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, beforeEach } from 'vitest'
import { App } from '@/app/App'
import { StoreProvider } from '@/app/StoreProvider'
import { spacesInLot } from '@/domain/campus'
import { createParkingStore, type ParkingStore } from '@/store/parkingStore'
import { createManualFeed } from './manualFeed'

export let sensors: ReturnType<typeof createManualFeed>
export let store: ParkingStore

export function open(hash = '#/') {
  window.location.hash = hash
  sensors = createManualFeed()
  store = createParkingStore(sensors.feed)
  store.resume()
  // StrictMode mounts everything twice, exactly as main.tsx does in development.
  render(
    <StrictMode>
      <StoreProvider store={store}>
        <App />
      </StoreProvider>
    </StrictMode>,
  )
  return userEvent.setup()
}

export const number = (n: number) => n.toLocaleString('en-US')
export const stat = (name: string) => screen.getByRole('group', { name }).textContent
export const nav = () => within(screen.getByRole('navigation', { name: 'Main' }))
export const map = () => within(screen.getByRole('region', { name: 'Campus map' }))
export const pin = (name: string) => map().getByRole('button', { name: new RegExp(`^${name}, `) })
export const stall = (id: string) => map().getByRole('button', { name: new RegExp(`^Space ${id},`) })
export const lotRows = () => within(screen.getByRole('list', { name: 'Lots' })).getAllByRole('listitem')
export const search = () => screen.getByRole('combobox', { name: 'Where are you headed?' })
export const lotHeading = (name: string) => screen.findByRole('heading', { level: 2, name })
export const spaceCard = () => within(screen.getByRole('region', { name: 'Selected space' }))
export const everyId = (lot: string) => spacesInLot(lot).map((s) => s.id)

beforeEach(() => {
  window.scrollTo = () => {}
  HTMLCanvasElement.prototype.getContext = () => null
  localStorage.clear()
})
afterEach(cleanup)

