import { ArrowUpRight } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { hrefFor } from '@/app/router'
import { LOTS } from '@/domain/campus'
import { AUDIENCES, LINKS } from './rates'

const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-aggie hover:underline">{children}</a>
)

export function PermitsPage() {
  const [audience, setAudience] = useState(0)
  const id = useId()
  const { note, rates } = AUDIENCES[audience]

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    const next = (audience + step + AUDIENCES.length) % AUDIENCES.length
    setAudience(next)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[next].focus()
  }

  return (
    <div className="mx-auto max-w-[1000px] px-4 pt-7 pb-14 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="text-[32px] leading-tight font-extrabold tracking-[-0.02em]">Permits & rates</h1>
          <p className="mt-1.5 text-base text-body">What it costs to park at A&amp;T, and where each permit works.</p>
        </div>
        <a
          href={LINKS.portal}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-aggie px-4 pt-0.5 text-[15px] font-bold text-white hover:bg-aggie-dark"
        >
          Buy a permit from A&amp;T <ArrowUpRight className="size-4" aria-hidden />
        </a>
      </div>

      <div role="tablist" aria-label="Who is parking" onKeyDown={onKeyDown} className="mt-6 flex gap-1 border-b border-[#c9d1d9]">
        {AUDIENCES.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === audience}
            aria-controls={`${id}-panel`}
            tabIndex={i === audience ? 0 : -1}
            onClick={() => setAudience(i)}
            className="-mb-px border-b-3 border-transparent px-3 pt-2.5 pb-2 text-base font-semibold text-muted transition-colors hover:text-ink aria-selected:border-aggie aria-selected:text-aggie sm:px-4"
          >
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${audience}`}>
        <p className="mt-4 max-w-[72ch] text-base leading-relaxed text-body">{note}</p>
        <table className="mt-4 w-full border-y border-line text-left text-base max-md:block">
          <thead className="sr-only">
            <tr><th scope="col">Permit</th><th scope="col">Price</th><th scope="col">Where it works</th><th scope="col">Map</th></tr>
          </thead>
          <tbody className="divide-y divide-line max-md:block">
            {rates.map(({ name, price, works, permit }) => (
              <tr key={name} className="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-4 max-md:py-3.5 md:[&>*]:py-3.5 md:[&>*]:pr-6 md:[&>*]:align-baseline">
                <th scope="row" className="font-bold md:w-52">{name}</th>
                <td className="font-bold whitespace-nowrap tabular-nums max-md:text-right md:w-40">{price}</td>
                <td className="text-[15px] leading-snug text-body max-md:col-span-2 max-md:mt-1">{works}</td>
                <td className="whitespace-nowrap max-md:col-span-2 max-md:mt-1.5 md:pr-0! md:text-right">
                  {permit && (
                    <a href={hrefFor('map', { permit })} aria-label={`Show ${name} lots on the map`} className="text-[15px] font-semibold text-aggie hover:underline">
                      Show on map
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-11 grid gap-x-14 gap-y-9 md:grid-cols-2">
        <Topic title="Keep your plate in view">
          Your permit is tied to your license plate, and cameras read it from the drive lane. If your car has no front plate,
          pull in nose first.
        </Topic>
        <Topic title="Accessible parking">
          Every major lot has accessible spaces. You need an A&amp;T permit plus a state placard or plate, registered in person
          at the parking office. <a href={hrefFor('map', { accessible: '1' })} className="font-semibold text-aggie hover:underline">See open accessible spaces</a>
        </Topic>
        <Topic title="Football game days">
          Regular permits don’t work during home games. These lots must be empty by 8 pm the night before:{' '}
          {LOTS.filter((lot) => lot.gameDay).map((lot, i) => (
            <span key={lot.id}>
              {i > 0 && ', '}
              <a href={hrefFor('map', { lot: lot.id })} className="font-semibold whitespace-nowrap text-aggie hover:underline">{lot.kind === 'deck' ? 'the deck' : lot.name}</a>
            </span>
          ))}
          . The Sockwell Hall lot closes at 4 pm. Homecoming has its own schedule.
        </Topic>
        <Topic title="Shuttles">
          The Park &amp; Ride shuttle loops between the Student Center, Lot 65 and Lot A4 on weekdays from 7 am to 7 pm. The
          Aggie Shuttle runs weekdays from 7 am to 11 pm. <External href={LINKS.shuttle}>Track shuttles on Passio GO!</External>
        </Topic>
        <Topic title="Paying by the hour">
          Pay for metered spaces with the <External href={LINKS.parkMobile}>ParkMobile app</External>. Buses and other oversized
          vehicles park at War Memorial Stadium, Lot 65.
        </Topic>
        <Topic title="Parking office">
          Obermeyer Parking Deck, 102 N. Laurel St.<br />
          Weekdays, 8 am to 5 pm<br />
          <a href="tel:+13362852027" className="font-semibold text-aggie hover:underline">336-285-2027</a>,{' '}
          <a href="mailto:ncatpark@ncat.edu" className="font-semibold text-aggie hover:underline">ncatpark@ncat.edu</a>
        </Topic>
      </div>

      <p className="mt-11 max-w-[76ch] border-t border-line pt-4 text-sm leading-relaxed text-muted">
        Rates and rules are from A&amp;T Parking &amp; Transportation Services as of December 2026. AggieSpot is a team engineering
        project and doesn’t sell permits, so check with the parking office before you buy.
      </p>
    </div>
  )
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-extrabold tracking-[-0.01em]">{title}</h2>
      <p className="mt-1 text-base leading-relaxed text-body">{children}</p>
    </section>
  )
}
