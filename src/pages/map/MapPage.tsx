import { useEffect, useMemo, useRef, useState } from 'react'
import { useParking } from '@/app/StoreProvider'
import { navigate, useRoute, type Params } from '@/app/router'
import { PublicNote } from '@/components/PublicNote'
import { isLotId, lotOf, placeBySlug, spaceById } from '@/domain/campus'
import { isPermitId } from '@/domain/permits'
import type { Space } from '@/domain/types'
import { spaceState } from '@/store/parkingState'
import { rankLots, type SearchResult } from '@/store/queries'
import { BrowsePanel } from './BrowsePanel'
import { CampusMap } from './CampusMap'
import { LotPanel } from './LotPanel'

/** Home: the whole campus on one map, with a panel to search, compare and look closer. */
export function MapPage() {
  const state = useParking((s) => s)
  const { params } = useRoute()
  const space = spaceById(params.space ?? '')
  const lotId = space?.lotId ?? params.lot
  const lot = isLotId(lotId) ? lotOf(lotId) : undefined
  const to = placeBySlug(params.to)
  const permit = isPermitId(params.permit) ? params.permit : 'any'
  const accessible = params.accessible === '1'
  const [chosenLevel, setLevel] = useState(1)
  const level = space?.level ?? chosenLevel

  /** Changes part of the address and keeps the rest, so filters survive a click on the map. */
  const go = (change: Params) => {
    if (space) setLevel(space.level)
    navigate('map', { to: params.to, permit: params.permit, accessible: params.accessible, lot: params.lot, space: params.space, ...change })
  }
  const pick = (result: SearchResult) => {
    if (result.kind === 'place') go({ to: result.place.slug, lot: '', space: '' })
    else if (result.kind === 'lot') go({ lot: result.lot.id, space: '' })
    else selectSpace(result.space)
  }
  const selectSpace = (next: Space) => go({ lot: next.lotId, space: next.id })

  // Wide screens scroll the panel, phones scroll the page. Either way, start at the top of what was picked.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    window.scrollTo(0, 0)
  }, [lot, space, to])

  const hour = new Date().getHours()
  const rows = useMemo(() => rankLots(state, { to, permit, accessible, hour }), [state, to, permit, accessible, hour])

  return (
    <div className="lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[400px_minmax(0,1fr)]">
      {/* On phones the map stays put and the panel scrolls up over it. */}
      <div className="sticky top-14 h-[56dvh] md:top-16 lg:static lg:order-2 lg:h-auto lg:min-h-0">
        <CampusMap
          rows={rows}
          lot={lot}
          space={space}
          to={to}
          level={level}
          accessible={accessible}
          onSelectLot={(id) => go({ lot: id, space: '' })}
          onSelectSpace={selectSpace}
        />
      </div>
      <div ref={panel} className="relative z-10 flex min-h-[calc(44dvh-3rem)] flex-col rounded-t-2xl bg-white shadow-[0_-6px_20px_rgb(10_37_64/0.14)] lg:order-1 lg:min-h-0 lg:overflow-y-auto lg:rounded-none lg:border-r lg:border-line lg:shadow-none">
        <h1 className={lot ? 'sr-only' : 'px-5 pt-5 text-[26px] leading-tight font-extrabold tracking-[-0.015em]'}>Find parking</h1>
        {lot ? (
          <LotPanel
            lot={lot}
            state={state}
            selected={spaceState(state, space?.id)}
            to={to}
            rows={rows}
            accessible={accessible}
            level={level}
            onLevel={(next) => { if (space) go({ space: '', lot: lot.id }); setLevel(next) }}
            onSelectSpace={selectSpace}
            onClearSpace={() => go({ space: '', lot: lot.id })}
            onBack={() => go({ lot: '', space: '' })}
            hrefParams={{ to: params.to, permit: params.permit, accessible: params.accessible }}
          />
        ) : (
          <BrowsePanel
            totals={state.totals}
            rows={rows}
            to={to}
            permit={permit}
            accessible={accessible}
            hour={hour}
            onPick={pick}
            onClearDestination={() => go({ to: '' })}
            onFilter={go}
            hrefParams={{ to: params.to, permit: params.permit, accessible: params.accessible }}
          />
        )}
        {/* Stays in view while the list scrolls, above the tab bar on phones. */}
        <PublicNote className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] mt-auto border-t border-line bg-white px-5 pt-2 pb-1.5 text-xs leading-snug text-muted md:bottom-0" />
      </div>
    </div>
  )
}
