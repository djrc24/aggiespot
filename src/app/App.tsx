import { useEffect } from 'react'
import { AboutPage } from '@/pages/about/AboutPage'
import { LotsPage } from '@/pages/lots/LotsPage'
import { MapPage } from '@/pages/map/MapPage'
import { PermitsPage } from '@/pages/permits/PermitsPage'
import { SensorsPage } from '@/pages/sensors/SensorsPage'
import { Header } from './Header'
import { useRoute, type Page } from './router'

const PAGE_VIEWS: Record<Page, { title: string; View: () => React.ReactNode }> = {
  map: { title: 'Find parking', View: MapPage },
  lots: { title: 'All lots', View: LotsPage },
  permits: { title: 'Permits & rates', View: PermitsPage },
  sensors: { title: 'Sensor monitoring', View: SensorsPage },
  about: { title: 'About', View: AboutPage },
}

export function App() {
  const { page } = useRoute()
  const { title, View } = PAGE_VIEWS[page]

  useEffect(() => {
    document.title = `${title} | AggieSpot`
    window.scrollTo(0, 0)
  }, [title])

  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <Header page={page} />
      <main>
        <View />
      </main>
    </div>
  )
}
