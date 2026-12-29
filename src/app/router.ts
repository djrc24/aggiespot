import { useMemo, useSyncExternalStore } from 'react'

export const PAGES = ['map', 'lots', 'permits', 'sensors', 'about'] as const
export type Page = (typeof PAGES)[number]
export type Params = Record<string, string | undefined>

export interface Route {
  page: Page
  params: Params
}

/** Hash links work from any static host, with no server rewrite rules. */
export function hrefFor(page: Page, params: Params = {}): string {
  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])))
  return `#/${page === 'map' ? '' : page}${query.size ? `?${query}` : ''}`
}

export function parseHash(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const page = PAGES.find((p) => p === path) ?? 'map'
  return { page, params: Object.fromEntries(new URLSearchParams(query)) }
}

export function navigate(page: Page, params: Params = {}, { replace = false } = {}): void {
  const href = hrefFor(page, params)
  if (!replace) {
    window.location.hash = href
    return
  }
  // replaceState is silent, so tell subscribers ourselves.
  window.history.replaceState(null, '', href)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return useMemo(() => parseHash(hash), [hash])
}
