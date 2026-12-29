import { useState } from 'react'
import { hrefFor } from '@/app/router'
import { formatTime } from '@/domain/format'
import type { Activity } from '@/store/parkingState'
import { StatusMark } from './status'

function describe({ kind, spaceId, sensorId }: Activity) {
  switch (kind) {
    case 'occupied':
      return <>Vehicle detected in Space <b>{spaceId}</b></>
    case 'available':
      return <>Space <b>{spaceId}</b> is now available</>
    case 'offline':
      return <>Sensor <b>{sensorId}</b> temporarily disconnected</>
    case 'reconnected':
      return <>Sensor <b>{sensorId}</b> reconnected successfully</>
  }
}

/** Newest events first. Entries that arrive while you watch slide in. */
export function ActivityFeed({ entries, label }: { entries: Activity[]; label: string }) {
  const [openedAt] = useState(() => entries[0]?.id ?? 0)
  return (
    <div role="log" aria-label={label} aria-live="off">
      {entries.length === 0 ? (
        <p className="py-3 text-[15px] text-muted">No changes yet. New sensor events will show up here.</p>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.id} className={entry.id > openedAt ? 'animate-arrive' : undefined}>
              <a
                href={hrefFor('map', { space: entry.spaceId })}
                className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 text-[15px] text-body transition-colors hover:bg-ground [&_b]:font-bold [&_b]:whitespace-nowrap [&_b]:text-ink"
              >
                <StatusMark kind={entry.kind} />
                <span className="min-w-0 flex-1 leading-snug">{describe(entry)}</span>
                <time dateTime={new Date(entry.at).toISOString()} className="shrink-0 text-sm text-muted tabular-nums">
                  {formatTime(entry.at)}
                </time>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
