import { describe, expect, it, vi } from 'vitest'
import {
  decodeHomeTabOrder,
  HOME_BAR_SLOTS,
  HOME_DESTINATIONS,
  isDefaultHomeTabOrder
} from './home-tab-order'

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }))

const decode = (order: readonly string[]) => decodeHomeTabOrder(JSON.stringify(order))

// A wrong read drops the owner's arrangement or leaves a tab with no way to open it.
it('gives an order saved by Reset before Workspaces was a tab the new default', () => {
  expect(
    decode(['bots', 'tasks', 'agents', 'activity', 'usage', 'automations', 'artifacts'])
  ).toEqual([
    'bots',
    'tasks',
    'agents',
    'workspaces',
    'activity',
    'usage',
    'automations',
    'artifacts'
  ])
})

it('keeps the bar an owner arranged before Workspaces was a tab, with Workspaces first under More', () => {
  expect(
    decode(['usage', 'agents', 'tasks', 'bots', 'usage', 'gone', 'activity', 'automations'])
  ).toEqual([
    'usage',
    'agents',
    'tasks',
    'workspaces',
    'bots',
    'activity',
    'automations',
    'artifacts'
  ])
})

it('leaves an order that already places Workspaces alone', () => {
  const own = [
    'workspaces',
    'activity',
    'bots',
    'agents',
    'usage',
    'automations',
    'tasks',
    'artifacts'
  ]
  expect(decode(own)).toEqual(own)
})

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
