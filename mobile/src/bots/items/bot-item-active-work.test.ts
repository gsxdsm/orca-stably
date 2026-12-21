import { describe, expect, it } from 'vitest'
import type { BotItem } from '../../../../src/shared/bots/bot-items'
import {
  aggregateActiveBotItemWork,
  countActiveBotItemWork,
  formatActiveBotItemWorkMessage
} from './bot-item-active-work'

const passthroughT = ((
  _key: string,
  defaultValue?: string,
  values?: Record<string, unknown>
): string => {
  let text = defaultValue ?? ''
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      text = text.replace(`{{${k}}}`, String(v))
    }
  }
  return text
}) as never

function makeLinks(links: BotItem['links']): Pick<BotItem, 'links'> {
  return { links }
}

function makeDispatchLink(
  ref: string,
  title: string,
  state: 'working' | 'completed' | 'failed' | 'stopped' | 'unknown' | 'missing'
): BotItem['links'][number] {
  return {
    kind: 'dispatch',
    ref,
    latest: null,
    title,
    state,
    host: null,
    startedAt: null,
    settledAt: null,
    report: null,
    pr: null
  }
}

function makeAutomationLink(
  ref: string,
  name: string,
  active: boolean
): BotItem['links'][number] {
  return { kind: 'automation', ref, name, active }
}

describe('bot-item-active-work', () => {
  it('counts only live dispatch workers and active automations', () => {
    const item = makeLinks([
      makeDispatchLink('d1', 'Worker 1', 'working'),
      makeDispatchLink('d2', 'Worker 2', 'unknown'),
      makeDispatchLink('d3', 'Worker 3', 'completed'),
      makeDispatchLink('d4', 'Worker 4', 'failed'),
      makeAutomationLink('a1', 'Auto 1', true),
      makeAutomationLink('a2', 'Auto 2', false)
    ])

    expect(countActiveBotItemWork(item)).toEqual({
      liveWorkers: 2,
      activeAutomations: 1,
      total: 3
    })
  })

  it('aggregates across multiple items and formats done/canceled confirmation copy', () => {
    const summary = aggregateActiveBotItemWork([
      makeLinks([makeDispatchLink('d1', 'W1', 'working')]),
      makeLinks([makeAutomationLink('a1', 'A1', true)])
    ])

    expect(summary).toEqual({ liveWorkers: 1, activeAutomations: 1, total: 2 })
    expect(formatActiveBotItemWorkMessage('done', summary, passthroughT)).toBe(
      'This task still has 1 running worker and 1 active automation. Mark it done anyway?'
    )
    expect(formatActiveBotItemWorkMessage('canceled', summary, passthroughT)).toBe(
      'This task still has 1 running worker and 1 active automation. Cancel it anyway?'
    )
  })
})
