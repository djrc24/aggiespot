# AggieSpot

A smart campus parking platform designed for North Carolina A&T State University. One map shows every space in 42 parking
locations, the Obermeyer Parking Deck included: 4,447 spaces in total. Pick a building to see the closest open parking,
or click a lot to zoom in to single spaces.

**See it live: https://djrc24.github.io/aggiespot/**

This is a student engineering project, not an official A&T service. Open counts are sample data.

## Run it

Needs [Node.js](https://nodejs.org) 24 or 26. Version 22 also works from 22.22.2 on.

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site and reloads as you edit |
| `npm test` | Runs the test suite |
| `npm run build` | Type-checks and builds the site into `dist/` |
| `npm run preview` | Serves the built site |

`dist/` can go on any static web host. It has to be served; opening `index.html` straight from disk won't work.

## Publish it

The site is published with GitHub Pages. Every push to `main` runs the tests, builds the site and puts it online, which
usually takes a minute or two (`.github/workflows/deploy.yml`). If a test fails, the version already online stays up.

```
git add -A
git commit -m "What changed"
git push
```

## What's in it

| Page | For | Shows |
| --- | --- | --- |
| Map | Drivers | Every space on campus, destination search, permit and accessible filters, lot and space details |
| Lots | Drivers | All locations side by side, sortable, with the driver's saved lots |
| Permits & rates | Drivers | What each permit costs and where it works |
| Sensors | Technical visitors | Every sensor's reading and status, the event log, pause and resume |
| About | Anyone curious | How detection works, how the map was made, how the site is built |

## How the data flows

```
sensor feed  ->  store  ->  map, lots, sensors, about
(raw µT)         (open or taken?)
```

- **The feed** (`src/feed`) sends batches of raw magnetic readings and nothing else.
- **The store** (`src/store`) compares each reading with that sensor's baseline. A change of 8 µT or more, in either
  direction, means a vehicle. It also keeps the totals and the event list.
- **The pages** (`src/pages`) only read from the store, so their numbers can't disagree.

Occupancy is occupied spaces divided by spaces with an online sensor. Offline spaces are left out because their state is
unknown.

## How the map works

`src/pages/map/paint.ts` draws the campus on one canvas. Streets and buildings are drawn once to a spare canvas and slid
into place, so moving the map only redraws the parking. The open lot also gets a real, invisible button over each space,
so spaces work with a mouse, touch, keyboard or screen reader.

## Where the map data comes from

- **Lots:** numbers and locations follow A&T's parking map.
- **Spaces:** traced row by row from North Carolina's public aerial photos (NC OneMap). They are not official counts, and
  a few spaces at row ends may be missing. The deck uses its published total of 514; how those split across its three
  levels is an estimate. Lots 50 and 51 were still being paved in the photos, so their rows follow the curbs.
- **Streets and buildings:** © OpenStreetMap contributors, under the Open Database License. Keep the credit on the map.
- **Permit prices and rules:** from A&T Parking & Transportation Services, checked December 29, 2026. Check them again each
  school year.
- **Lot 27** is 0.7 miles north of the Student Center, so it's drawn in a circle at the edge of the map.
- **University apartment lots** have no lot numbers on A&T's map and aren't included.

## Where readings come from today

`src/feed/simulatedFeed.ts` generates them. It models cars arriving and leaving: a change somewhere on campus every 1.2 to
2.4 seconds, spaces near the building filling first, a two-minute cooldown before the same space changes again, and
occasional sensor outages. No hardware or server is involved.

## Connecting real sensors

Write one object that implements `SensorFeed` (`src/feed/SensorFeed.ts`) and pass it to the store in `src/main.tsx`.
Nothing else changes. A WebSocket version would look like this:

```ts
import type { SensorFeed } from './SensorFeed'

export const createWebSocketFeed = (url: string): SensorFeed => ({
  connect(listener) {
    const socket = new WebSocket(url)
    // Each message from the server is an array of feed messages.
    socket.onmessage = (event) => listener(JSON.parse(event.data))
    return () => socket.close()
  },
})
```

The server should send a `snapshot` message on connect, then `reading` and `offline` messages as they happen. A real
deployment would also need reconnection handling, and measured baselines in place of the generated ones in
`src/domain/campus.ts`.

## Where to change things

| To change | Edit |
| --- | --- |
| Lot names, nearby buildings, visitor and game-day rules | `src/domain/lots.ts` |
| Rows of spaces | `src/domain/data/lots.json` |
| Which permits work where | `src/domain/permits.ts` |
| Permit prices | `src/pages/permits/rates.ts` |
| Detection threshold | `src/domain/detection.ts` |
| Event timing, busyness, outages | `src/feed/simulatedFeed.ts` |
| Colors and fonts | `src/index.css` |

In `lots.json`, each row is `[x1, y1, x2, y2, vx, vy, count, depth, accessible, skipped, level]`: the line along the closed
end of the spaces, the direction from there to the aisle, how many spaces fit on the line, how deep they are, and which
ones are accessible or left out. Positions are meters east and south of the campus center.
