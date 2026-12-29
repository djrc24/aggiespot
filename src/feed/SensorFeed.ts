/**
 * The boundary between AggieSpot and its sensors.
 *
 * A feed reports raw magnetic readings only. It never says whether a space is
 * occupied: the store decides that by comparing each reading to the sensor's
 * baseline. Any source that can send these messages will work, so replacing the
 * built-in feed with a WebSocket means writing one more `SensorFeed`.
 */
export interface SensorSnapshot {
  sensorId: string
  /** Last raw reading, in microtesla. */
  fieldUt: number
  online: boolean
  /** When the last reading arrived (ms since epoch). */
  at: number
  /** When the space entered its current state (ms since epoch). */
  since: number
}

export type FeedMessage =
  /** Full picture, sent once each time a client connects. */
  | { type: 'snapshot'; sensors: SensorSnapshot[] }
  /** One raw reading. The first reading after `offline` means the sensor is back. */
  | { type: 'reading'; sensorId: string; fieldUt: number; at: number }
  /** The gateway stopped hearing from this sensor. */
  | { type: 'offline'; sensorId: string; at: number }

/** Messages arrive in batches, oldest first. A batch can hold just one. */
export type FeedListener = (messages: FeedMessage[]) => void

export interface SensorFeed {
  /** Opens the connection and returns a function that closes it. */
  connect(listener: FeedListener): () => void
}
