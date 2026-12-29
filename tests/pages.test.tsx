// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { LOTS, SPACES } from '@/domain/campus'
import { number, stat, nav, everyId, open, sensors, store } from './renderApp'

describe('navigation', () => {
  test('every tab opens its page, and the map is home', async () => {
    const user = open()
    expect(screen.getByRole('heading', { level: 1, name: 'Find parking' })).toBeTruthy()
    for (const [link, heading] of [
      ['Lots', 'All lots'],
      ['Permits & rates', 'Permits & rates'],
      ['Sensors', 'Sensor monitoring'],
      ['About', 'About AggieSpot'],
      ['Map', 'Find parking'],
    ]) {
      await user.click(nav().getByRole('link', { name: link }))
      expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy()
      expect(nav().getByRole('link', { name: link }).getAttribute('aria-current')).toBe('page')
    }
  })

  test.each(['#/', '#/?space=22-014', '#/lots', '#/permits'])('%s keeps sensor jargon off the driver pages', (hash) => {
    open(hash)
    expect(screen.getByRole('main').textContent).not.toMatch(/µT|microtesla|magnet|baseline|threshold|AGS-/i)
  })
})

describe('all lots', () => {
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)

  test('lists every lot with counts that match the map', () => {
    open('#/lots')
    expect(rows()).toHaveLength(LOTS.length)
    act(() => sensors.park(...everyId('DECK').slice(0, 10)))
    expect(rows().find((r) => r.textContent!.includes('Obermeyer Parking Deck'))!.textContent).toContain('504')
    expect(stat('Open now')).toContain(number(SPACES.length - 10))
  })

  test('sorts and searches', async () => {
    const user = open('#/lots')
    await user.click(screen.getByRole('button', { name: 'Lot' }))
    expect(rows()[1].textContent).toContain('Lot 1')
    await user.type(screen.getByRole('searchbox', { name: 'Search lots' }), 'stadium')
    expect(rows().map((r) => within(r).getByRole('link').textContent)).toEqual(['Lot 65', 'Lot A3', 'Lot A4'])
  })
})

describe('permits', () => {
  test('shows rates for each kind of driver', async () => {
    const user = open('#/permits')
    expect(screen.getByRole('table').textContent).toContain('$242')
    await user.click(screen.getByRole('tab', { name: 'Visitors' }))
    expect(screen.getByRole('table').textContent).toContain('$1 per hour')
    await user.click(screen.getByRole('tab', { name: 'Faculty & staff' }))
    expect(screen.getByRole('table').textContent).toContain('$278')
  })

  test('each permit links to the lots it covers', () => {
    open('#/permits')
    expect(screen.getByRole('link', { name: 'Show Park & Ride lots on the map' }).getAttribute('href')).toBe('#/?permit=parkride')
  })
})

describe('sensor monitoring', () => {
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)

  test('statistics follow the sensors', () => {
    open('#/sensors')
    act(() => {
      sensors.park('1-001', 'A3-010')
      sensors.drop('22-003')
    })
    expect(stat('Sensors online')).toContain(number(SPACES.length - 1))
    expect(stat('Vehicles')).toContain('2')
    expect(stat('Offline')).toContain('1')
  })

  test('filters stay in step with the map data', async () => {
    const user = open('#/sensors')
    act(() => {
      sensors.park('1-001', '13-005')
      sensors.drop('16-009')
    })
    await user.click(screen.getByRole('button', { name: /^Vehicle detected/ }))
    expect(rows()).toHaveLength(2)
    act(() => sensors.leave('13-005'))
    expect(rows()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /^Offline/ }))
    expect(rows()).toHaveLength(1)
    expect(rows()[0].textContent).toContain('16-009')
  })

  test('search and lot narrow the list together', async () => {
    const user = open('#/sensors')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Lot' }), '22')
    await user.type(screen.getByRole('searchbox', { name: 'Search sensors' }), '22-007')
    expect(rows()).toHaveLength(1)
    await user.clear(screen.getByRole('searchbox', { name: 'Search sensors' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search sensors' }), '1-001')
    expect(screen.getByText(/No sensors match/)).toBeTruthy()
  })

  test('pages through the full list', async () => {
    const user = open('#/sensors')
    expect(rows()[0].textContent).toContain('AGS-0001')
    const size = rows().length
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(rows()[0].textContent).toContain(`AGS-${String(size + 1).padStart(4, '0')}`)
  })

  test('the event log describes each kind of event', () => {
    open('#/sensors')
    act(() => {
      sensors.park('22-014')
      sensors.leave('22-014')
      sensors.drop('1-003')
      sensors.leave('1-003')
    })
    const entries = within(screen.getByRole('log', { name: 'Event log' })).getAllByRole('listitem').map((row) => row.textContent)
    expect(entries).toHaveLength(4)
    expect(entries[0]).toContain('reconnected')
    expect(entries[1]).toContain('disconnected')
    expect(entries[2]).toContain('Space 22-014 is now available')
    expect(entries[3]).toContain('Vehicle detected in Space 22-014')
  })

  test('pause holds the numbers everywhere and resume restarts them', async () => {
    const user = open('#/sensors')
    expect(screen.getByRole('status').textContent).toContain('Live')
    await user.click(screen.getByRole('button', { name: 'Pause live updates' }))
    expect(screen.getByRole('status').textContent).toContain('Paused')
    act(() => sensors.park('1-001'))
    expect(store.getState().totals.occupied).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Resume live updates' }))
    act(() => sensors.park('1-001'))
    expect(stat('Vehicles')).toContain('1')
  })
})

describe('about', () => {
  test('moving the car over the sensor crosses the threshold', () => {
    open('#/about')
    const car = screen.getByRole('slider', { name: 'Car position' })
    expect(screen.getByTestId('demo-result').textContent).toContain('No vehicle detected')
    const middle = (Number(car.getAttribute('aria-valuemin')) + Number(car.getAttribute('aria-valuemax'))) / 2
    fireEvent.keyDown(car, { key: 'Home' })
    for (let i = 0; i < 200 && Number(car.getAttribute('aria-valuenow')) < middle; i++)
      fireEvent.keyDown(car, { key: 'ArrowRight' })
    expect(screen.getByTestId('demo-result').textContent).toMatch(/^Vehicle detected/)
  })
})

describe('public note', () => {
  const note = /Student engineering project, not an official A&T service\. Open counts are sample data\./

  test.each(['#/', '#/?lot=22', '#/?space=22-050', '#/about'])('says whose project this is and that counts are samples on %s', (address) => {
    open(address)
    expect(screen.getByText(note)).toBeTruthy()
  })
})
