import { SPACES, spaceById } from '@/domain/campus'
import type { FeedListener, FeedMessage, SensorFeed } from '@/feed/SensorFeed'

/** A feed driven by hand, standing in for a real sensor gateway. Every space starts empty. */
export function createManualFeed(startAt = Date.UTC(2026, 8, 14, 16, 0)) {
  const listeners = new Set<FeedListener>()
  let clock = startAt
  const send = (...messages: FeedMessage[]) => listeners.forEach((listener) => listener(messages))
  const reading = (id: string, change: number): FeedMessage => {
    const space = spaceById(id)!
    return { type: 'reading', sensorId: space.sensorId, fieldUt: space.baselineUt + change, at: (clock += 1000) }
  }
  const feed: SensorFeed = {
    connect(listener) {
      listeners.add(listener)
      listener([
        {
          type: 'snapshot',
          sensors: SPACES.map((s) => ({ sensorId: s.sensorId, fieldUt: s.baselineUt, online: true, at: startAt, since: startAt })),
        },
      ])
      return () => listeners.delete(listener)
    },
  }
  return {
    feed,
    listeners,
    park: (...ids: string[]) => send(...ids.map((id) => reading(id, 20))),
    leave: (...ids: string[]) => send(...ids.map((id) => reading(id, 0.4))),
    drop: (...ids: string[]) =>
      send(...ids.map((id): FeedMessage => ({ type: 'offline', sensorId: spaceById(id)!.sensorId, at: (clock += 1000) }))),
  }
}
