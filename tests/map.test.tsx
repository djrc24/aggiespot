// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { LOTS, SPACES, lotOf, spacesInLot } from '@/domain/campus'
import { campusView, fitClear } from '@/pages/map/mapView'
import { number, stat, map, pin, stall, lotRows, search, lotHeading, spaceCard, everyId, open, sensors } from './renderApp'

const scale = () => Number(/scale\(([\d.]+)\)/.exec(document.querySelector('svg g[transform]')?.getAttribute('transform') ?? '')?.[1])

describe('campus map size', () => {
  let resize: (width: number, height: number) => void
  afterEach(() => vi.unstubAllGlobals())

  test('fits the window it is in, even when that changes during a flight', async () => {
    let now = { width: 1040, height: 836 }
    const callbacks = new Set<() => void>()
    vi.stubGlobal('ResizeObserver', class {
      callback: () => void
      constructor(callback: () => void) { this.callback = callback }
      observe() { callbacks.add(this.callback); setTimeout(this.callback) }
      disconnect() { callbacks.delete(this.callback) }
    })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => now.width)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => now.height)
    resize = (width, height) => { now = { width, height }; callbacks.forEach((callback) => callback()) }

    const user = open()
    await new Promise((done) => setTimeout(done, 900))
    expect(scale()).toBeCloseTo(campusView(now).k, 5)

    await user.click(pin('Lot 22'))
    await new Promise((done) => setTimeout(done, 200))
    resize(700, 500)
    await new Promise((done) => setTimeout(done, 900))
    expect(scale()).toBeCloseTo(fitClear(lotOf('22').bounds, now, 48, 11).k, 5)
    vi.restoreAllMocks()
  })
})

describe('campus map', () => {
  test('shows every lot with its open count, and follows changes', () => {
    open()
    expect(screen.getByText(number(SPACES.length))).toBeTruthy()
    const labels = map().getAllByRole('button', { hidden: true }).map((b) => b.getAttribute('aria-label'))
    for (const lot of LOTS) expect(labels).toContain(`${lot.name}, ${lot.place}: ${lot.capacity} of ${lot.capacity} open`)
    act(() => sensors.park('22-001', '22-002'))
    expect(pin('Lot 22').getAttribute('aria-label')).toContain('91 of 93 open')
    expect(screen.getByText(number(SPACES.length - 2))).toBeTruthy()
  })

  test('clicking a pin opens the lot, and going back returns to the list', async () => {
    const user = open()
    act(() => sensors.park('22-001'))
    await user.click(pin('Lot 22'))
    await lotHeading('Lot 22')
    expect(stat('Open now')).toContain('92')
    expect(map().getAllByRole('button', { name: /^Space 22-/ })).toHaveLength(93)
    await user.click(screen.getByRole('button', { name: 'All lots' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Find parking' })).toBeTruthy()
    expect(map().queryByRole('button', { name: /^Space 22-/ })).toBeNull()
  })

  test('the map flies to a lot when it is picked, and back out again', async () => {
    const user = open()
    await waitFor(() => expect(scale()).toBeGreaterThan(0))
    const campus = scale()
    await user.click(pin('Lot 22'))
    await waitFor(() => expect(scale()).toBeGreaterThan(campus * 5), { timeout: 2000 })
    expect(pin('Lot 22').textContent).toContain('Lot 22')
    await user.click(screen.getByRole('button', { name: 'All lots' }))
    await waitFor(() => expect(scale()).toBeCloseTo(campus, 3), { timeout: 2000 })
  })

  test('picking a lot or a space brings the panel back to the top', async () => {
    const user = open()
    const scrollTo = vi.spyOn(window, 'scrollTo')
    const panel = screen.getByRole('heading', { name: 'Find parking' }).parentElement!
    panel.scrollTop = 900
    await user.click(pin('Lot 22'))
    expect(panel.scrollTop).toBe(0)
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
    panel.scrollTop = 300
    await user.click(stall('22-050'))
    expect(panel.scrollTop).toBe(0)
  })

  test('the selected space comes before the rest of the lot', () => {
    open('#/?space=22-050')
    const card = screen.getByRole('region', { name: 'Selected space' })
    const count = screen.getByRole('group', { name: 'Open now' })
    expect(card.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test('lots a permit does not cover lose their pins, and filters that match nothing can be cleared', async () => {
    const user = open('#/?permit=deck')
    expect(pin('Obermeyer Parking Deck')).toBeTruthy()
    expect(map().queryByRole('button', { name: /^Lot 22, / })).toBeNull()
    cleanup()
    // Mid-morning, when Park & Ride permits only work in lots with no accessible spaces.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 0, 14, 11) })
    open('#/?permit=parkride&accessible=1')
    expect(screen.queryByRole('heading', { name: 'Lots with the most room' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(lotRows()).toHaveLength(LOTS.length))
    vi.useRealTimers()
  })

  test('clicking a space shows its details, and they stay current', async () => {
    const user = open('#/?lot=22')
    await user.click(stall('22-014'))
    expect(spaceCard().getByRole('heading', { name: 'Space 22-014' })).toBeTruthy()
    expect(spaceCard().getByText(/^Open/)).toBeTruthy()
    expect(stall('22-014').getAttribute('aria-pressed')).toBe('true')
    act(() => sensors.park('22-014'))
    expect(spaceCard().getByText(/^Taken/)).toBeTruthy()
    expect(stall('22-014').getAttribute('aria-label')).toMatch(/^Space 22-014, taken/)
    act(() => sensors.drop('22-014'))
    expect(spaceCard().getByText(/^No live data/)).toBeTruthy()
  })

  test('the closest open space is one click away', async () => {
    const user = open('#/?lot=22')
    await user.click(screen.getByRole('button', { name: 'Closest open space' }))
    const best = [...spacesInLot('22')].filter((s) => !s.accessible).sort((a, b) => a.distance - b.distance)[0]
    expect(spaceCard().getByRole('heading', { name: `Space ${best.id}` })).toBeTruthy()
  })

  test('a full lot says so and points to the nearest lot with room', async () => {
    const user = open('#/?lot=22')
    act(() => sensors.park(...everyId('22')))
    expect(screen.getByRole('button', { name: 'Closest open space' }).hasAttribute('disabled')).toBe(true)
    await user.click(screen.getByRole('link', { name: /^Try Lot \d+/ }))
    expect(screen.queryByRole('heading', { level: 2, name: 'Lot 22' })).toBeNull()
  })

  test('the deck switches between levels', async () => {
    const user = open('#/?lot=DECK')
    const onLevel = (n: number) => spacesInLot('DECK').filter((s) => s.level === n).length
    expect(map().getAllByRole('button', { name: /^Space DECK-/ })).toHaveLength(onLevel(1))
    await user.click(screen.getByRole('button', { name: /^Level 3/ }))
    expect(map().getAllByRole('button', { name: /^Space DECK-/ })).toHaveLength(onLevel(3))
  })

  test('directions open in a maps app', () => {
    open('#/?lot=22')
    expect(screen.getByRole('link', { name: 'Directions' }).getAttribute('href')).toContain('google.com/maps/dir')
  })

  test('arrow keys move between neighboring spaces and Enter selects', async () => {
    open('#/?lot=22')
    stall('22-002').focus()
    fireEvent.keyDown(stall('22-002'), { key: 'ArrowDown' })
    const next = document.activeElement!
    expect(next).not.toBe(stall('22-002'))
    expect(next.getAttribute('aria-label')).toMatch(/^Space 22-/)
    fireEvent.keyDown(next, { key: 'Enter' })
    await screen.findByRole('region', { name: 'Selected space' })
    expect(spaceCard().getByRole('heading').textContent).toBe(next.getAttribute('aria-label')!.split(',')[0])
  })
})

describe('finding parking', () => {
  test('a destination puts the shortest walk first', async () => {
    const user = open()
    await user.type(search(), 'library')
    await user.click(await screen.findByRole('option', { name: /Bluford Library/ }))
    expect(await screen.findByText('Closest to Bluford Library')).toBeTruthy()
    expect(within(lotRows()[0]).getByText(/^Lot (4|34)$/)).toBeTruthy()
    expect(lotRows()[0].textContent).toMatch(/1 min walk/)
    await user.click(screen.getByRole('button', { name: 'Clear destination' }))
    expect(lotRows()[0].textContent).toContain('Obermeyer Parking Deck')
  })

  test('a tap still picks a result when a phone takes focus off the box first', async () => {
    const user = open()
    const scrollTo = vi.spyOn(window, 'scrollTo')
    await user.type(search(), 'library')
    fireEvent.blur(search(), { relatedTarget: null })
    scrollTo.mockClear()
    fireEvent.click(screen.getByRole('option', { name: /Bluford Library/ }))
    expect(await screen.findByText('Closest to Bluford Library')).toBeTruthy()
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 0))
  })

  test('the results close on a click elsewhere or when tabbing away', async () => {
    const user = open()
    await user.type(search(), 'library')
    await user.click(screen.getByRole('heading', { name: 'Find parking' }))
    expect(screen.queryByRole('option', { name: /Bluford Library/ })).toBeNull()
    await user.clear(search())
    await user.type(search(), 'library')
    expect(screen.getByRole('option', { name: /Bluford Library/ })).toBeTruthy()
    await user.tab()
    await user.tab()
    expect(screen.queryByRole('option', { name: /Bluford Library/ })).toBeNull()
  })

  test('the keyboard can pick a result', async () => {
    const user = open()
    await user.type(search(), '22-14{Enter}')
    expect(spaceCard().getByRole('heading', { name: 'Space 22-014' })).toBeTruthy()
  })

  test('an unknown search says so', async () => {
    const user = open()
    await user.type(search(), 'hogwarts')
    expect(await screen.findByText(/Nothing matches/)).toBeTruthy()
  })

  test('choosing a permit leaves only the lots it covers, in the list and on the map', async () => {
    const user = open()
    expect(lotRows()).toHaveLength(LOTS.length)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Permit' }), 'No permit (hourly)')
    expect(lotRows()).toHaveLength(3)
    expect(pin('Lot 22')).toBeTruthy()
    expect(map().queryByRole('button', { name: /^Lot 1, / })).toBeNull()
  })

  test('accessible only counts accessible spaces', async () => {
    const user = open()
    await user.click(screen.getByRole('checkbox', { name: 'Accessible spaces' }))
    const accessible = spacesInLot('22').filter((s) => s.accessible).length
    expect(lotRows().find((r) => within(r).queryByText('Lot 22'))!.textContent).toContain(`${accessible} open`)
    expect(lotRows().length).toBeLessThan(LOTS.length)
  })

  test('saved lots move to the top and are remembered', async () => {
    const user = open('#/?lot=47')
    await user.click(screen.getByRole('button', { name: 'Save lot' }))
    cleanup()
    open()
    expect(lotRows()[0].textContent).toContain('Lot 47')
  })
})
