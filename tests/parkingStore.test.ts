import { describe, expect, test } from 'vitest'
import { createParkingStore } from '@/store/parkingStore'
import { createManualFeed } from './manualFeed'

describe('parking store', () => {
  test('goes live on start and tells subscribers about changes', () => {
    const { feed, park } = createManualFeed()
    const store = createParkingStore(feed)
    expect(store.getState().live).toBe(false)
    store.resume()
    expect(store.getState().live).toBe(true)
    let calls = 0
    store.subscribe(() => calls++)
    park('22-001')
    expect(calls).toBe(1)
    expect(store.getState().totals.occupied).toBe(1)
  })

  test('tells subscribers once per batch, however many readings it holds', () => {
    const { feed, park } = createManualFeed()
    const store = createParkingStore(feed)
    store.resume()
    let calls = 0
    store.subscribe(() => calls++)
    park('22-001', '22-002', '1-001')
    expect(calls).toBe(1)
    expect(store.getState().totals.occupied).toBe(3)
  })

  test('pausing freezes the state and resuming keeps the activity history', () => {
    const { feed, park, listeners } = createManualFeed()
    const store = createParkingStore(feed)
    store.resume()
    park('22-001')
    store.pause()
    expect(store.getState().live).toBe(false)
    expect(listeners.size).toBe(0)
    park('22-002')
    expect(store.getState().totals.occupied).toBe(1)
    store.resume()
    expect(store.getState().activity).toHaveLength(1)
  })

  test('resuming twice opens only one connection', () => {
    const { feed, listeners } = createManualFeed()
    const store = createParkingStore(feed)
    store.resume()
    store.resume()
    expect(listeners.size).toBe(1)
  })
})
