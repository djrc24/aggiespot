import { Info, List, Map, Radio, Ticket, type LucideIcon } from 'lucide-react'
import { Fragment } from 'react'
import { Logo } from '@/components/Logo'
import { useParking } from './StoreProvider'
import { hrefFor, type Page } from './router'

interface Tab {
  page: Page
  label: string
  short?: string
  Icon: LucideIcon
}

/** For drivers. */
const DRIVER_TABS: Tab[] = [
  { page: 'map', label: 'Map', Icon: Map },
  { page: 'lots', label: 'Lots', Icon: List },
  { page: 'permits', label: 'Permits & rates', short: 'Permits', Icon: Ticket },
]
/** For anyone curious about how it works. */
const PROJECT_TABS: Tab[] = [
  { page: 'sensors', label: 'Sensors', Icon: Radio },
  { page: 'about', label: 'About', Icon: Info },
]

export function Header({ page }: { page: Page }) {
  const live = useParking((s) => s.live)
  return (
    <header className="sticky top-0 z-30 bg-aggie text-white">
      <div className="flex h-14 items-stretch px-4 md:h-16 md:px-6">
        <a href={hrefFor('map')} className="flex items-center focus-visible:outline-white md:mr-9" aria-label="AggieSpot home">
          <Logo />
        </a>

        {/* One nav for both layouts: a tab bar on phones, header links from tablet up. */}
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] text-muted md:static md:flex md:flex-1 md:gap-1 md:border-0 md:bg-transparent md:pb-0 md:text-white/80"
        >
          {[DRIVER_TABS, PROJECT_TABS].map((tabs, group) => (
            <Fragment key={group}>
              {tabs.map(({ page: target, label, short = label, Icon }, i) => (
                <a
                  key={target}
                  href={hrefFor(target)}
                  aria-label={label}
                  aria-current={page === target ? 'page' : undefined}
                  className={`flex h-16 flex-col items-center justify-center gap-1 border-t-3 border-transparent text-xs font-semibold transition-colors focus-visible:outline-offset-[-4px] aria-[current=page]:border-gold aria-[current=page]:text-aggie md:h-auto md:border-t-0 md:border-b-3 md:px-3 md:pt-[3px] md:text-base md:hover:text-white md:focus-visible:outline-white md:aria-[current=page]:text-white ${
                    group === 1 ? `max-md:bg-ground md:text-[15px] md:font-medium ${i === 0 ? 'md:ml-auto' : ''}` : ''
                  }`}
                >
                  <Icon className="size-5 md:hidden" aria-hidden />
                  <span className="lg:hidden">{short}</span>
                  <span className="hidden lg:inline">{label}</span>
                </a>
              ))}
            </Fragment>
          ))}
        </nav>

        <span role="status" className="flex items-center gap-2 text-[15px] font-semibold max-md:ml-auto md:ml-5 md:border-l md:border-white/25 md:pl-5">
          <span aria-hidden className={`size-2.5 rounded-full ${live ? 'animate-beat bg-available' : 'bg-white/50'}`} />
          {live ? 'Live' : 'Paused'}
        </span>
      </div>
    </header>
  )
}
