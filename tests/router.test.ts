import { describe, expect, test } from 'vitest'
import { hrefFor, parseHash } from '@/app/router'

describe('router', () => {
  test.each([
    ['', 'map'],
    ['#/', 'map'],
    ['#/map', 'map'],
    ['#/lots', 'lots'],
    ['#/permits', 'permits'],
    ['#/sensors', 'sensors'],
    ['#/about', 'about'],
    ['#/nowhere', 'map'],
  ])('%s opens %s', (hash, page) => expect(parseHash(hash).page).toBe(page))

  test('keeps parameters through a round trip', () => {
    const route = parseHash(hrefFor('map', { lot: '22', space: '22-014', to: 'price-hall' }))
    expect(route).toEqual({ page: 'map', params: { lot: '22', space: '22-014', to: 'price-hall' } })
  })

  test('leaves empty parameters out of the link', () => {
    expect(hrefFor('sensors', { q: '', status: undefined })).toBe('#/sensors')
    expect(hrefFor('map')).toBe('#/')
  })
})
