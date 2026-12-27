import { describe, expect, it } from 'vitest'
import {
  decodeHomeTabOrder,
  HOME_BAR_SLOTS,
  HOME_DESTINATIONS,
  isDefaultHomeTabOrder
} from './home-tab-order'

describe('home-tab-order', () => {
  it('places tasks in the default visible bottom tab bar slots', () => {
    const visibleBarDestinations = HOME_DESTINATIONS.slice(0, HOME_BAR_SLOTS)
    expect(visibleBarDestinations).toContain('bots')
    expect(visibleBarDestinations).toContain('tasks')
  })

  it('returns the default order with tasks in the visible bar when no saved order exists', () => {
    const order = decodeHomeTabOrder(null)
    expect(isDefaultHomeTabOrder(order)).toBe(true)
    expect(order.slice(0, HOME_BAR_SLOTS)).toContain('tasks')
  })

  it('appends missing destinations and drops unknown or duplicate ids', () => {
    const order = decodeHomeTabOrder(JSON.stringify(['bots', 'unknown-tab', 'bots', 'agents']))
    expect(order[0]).toBe('bots')
    expect(order[1]).toBe('agents')
    expect(order).toContain('tasks')
    expect(new Set(order).size).toBe(HOME_DESTINATIONS.length)
  })

  it('falls back to the default order on malformed JSON', () => {
    const order = decodeHomeTabOrder('{not-valid-json')
    expect(order).toEqual(HOME_DESTINATIONS)
  })
})
