import type { ReactNode } from 'react'
import { PublicNote } from '@/components/PublicNote'
import { LOTS, SPACES } from '@/domain/campus'
import { formatCount } from '@/domain/format'
import { ReadingPath } from './ReadingPath'
import { SensorDemo } from './SensorDemo'

const PROJECT = [
  ['Project name', 'AggieSpot Parking App'],
  ['Institution', 'North Carolina A&T State University'],
  ['Project type', 'Team Engineering Project'],
  ['Core technology', 'Magnetic Vehicle Detection and Parking Occupancy Monitoring'],
]

export function AboutPage() {
  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-8 pb-14 md:px-6 md:pt-10">
      <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.02em] md:text-[38px]">About AggieSpot</h1>
      <p className="mt-3 max-w-[62ch] text-lg leading-relaxed text-body">
        AggieSpot is a smart parking system designed for North Carolina A&amp;T State University. A magnetic sensor in each
        space detects whether a car is there, so students, faculty and visitors can find an open space before they drive to it.
      </p>

      <Section title="The problem">
        <Prose>
          <p>
            Drivers can’t tell which lots have room until they are already in them. They circle the rows, try the next lot, and
            circle again. That costs time before class and adds traffic around campus, even when there are open spaces a short
            walk away.
          </p>
        </Prose>
      </Section>

      <Section title="How a sensor detects a car">
        <Prose>
          <p>
            Earth’s magnetic field is steady, at roughly 50 µT in North Carolina. A car holds a lot of steel, and steel pulls
            the field toward itself. A small magnetometer set in the pavement notices that shift when a car parks above it.
          </p>
        </Prose>
        <div className="mt-6"><SensorDemo /></div>
      </Section>

      <Section title="From reading to open space">
        <Prose>
          <p>
            Each reading goes to one central system, which compares it with that sensor’s baseline and works out whether the
            space is taken. The map, the lot list and the sensor page all draw from that one record, so they always agree.
            Here is the latest change:
          </p>
        </Prose>
        <div className="mt-6"><ReadingPath /></div>
      </Section>

      <Section title="How the campus map was made">
        <Prose>
          <p>
            Lot numbers and locations follow A&amp;T’s own parking map. Each surface space was traced from North Carolina’s public
            aerial photos, row by row, and set on streets and buildings from OpenStreetMap. The Obermeyer deck is laid out from
            its published size of 514 spaces on three levels. Lots 50 and 51 were still being paved when the photos were taken,
            so their rows follow the finished curbs.
          </p>
          <p className="mt-3">That adds up to {formatCount(SPACES.length)} spaces in {LOTS.length} locations.</p>
        </Prose>
      </Section>

      <Section title="How it’s built">
        <dl className="grid gap-x-10 gap-y-5 md:grid-cols-3 [&_dd]:mt-1 [&_dd]:text-base [&_dd]:leading-relaxed [&_dd]:text-body [&_dt]:text-lg [&_dt]:font-bold">
          <div>
            <dt>Sensor feed</dt>
            <dd>Sends raw magnetic readings and nothing else. It sits behind one small interface, so any source of readings can plug in.</dd>
          </div>
          <div>
            <dt>Central store</dt>
            <dd>Turns each reading into open or taken, keeps every total, and updates only the lots that changed.</dd>
          </div>
          <div>
            <dt>Campus map</dt>
            <dd>Draws all {formatCount(SPACES.length)} spaces on one canvas, with real buttons on top so it works by touch, mouse, keyboard or screen reader.</dd>
          </div>
        </dl>
        <p className="mt-5 text-base text-body">Written in TypeScript with React and Tailwind CSS.</p>
      </Section>

      <Section title="What it could improve">
        <dl className="grid gap-x-10 gap-y-5 md:grid-cols-3 [&_dd]:mt-1 [&_dd]:text-base [&_dd]:leading-relaxed [&_dd]:text-body [&_dt]:text-lg [&_dt]:font-bold">
          <div>
            <dt>Less time searching</dt>
            <dd>Drivers could pick a lot with open spaces and go straight to it.</dd>
          </div>
          <div>
            <dt>Less traffic in full lots</dt>
            <dd>Fewer cars circling would mean less congestion around busy buildings.</dd>
          </div>
          <div>
            <dt>Better planning</dt>
            <dd>Occupancy records could show the university which lots fill first and when.</dd>
          </div>
        </dl>
      </Section>

      <Section title="Project information">
        <dl className="max-w-3xl divide-y divide-line border-y border-line text-base">
          {PROJECT.map(([term, value]) => (
            <div key={term} className="grid gap-x-6 py-3 sm:grid-cols-[200px_1fr]">
              <dt className="text-muted">{term}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <PublicNote className="mt-5 max-w-3xl text-base text-body" />
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted">
          Map data © OpenStreetMap contributors. Aerial photos: NC OneMap, NC Center for Geographic Information and Analysis, and
          the NC 911 Board.
        </p>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-11">
      <h2 className="mb-2.5 text-2xl font-extrabold tracking-[-0.015em]">{title}</h2>
      {children}
    </section>
  )
}

const Prose = ({ children }: { children: ReactNode }) => (
  <div className="max-w-[66ch] text-[17px] leading-relaxed text-body">{children}</div>
)
