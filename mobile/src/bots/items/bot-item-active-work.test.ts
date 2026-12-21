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

describe('bot-item-active-work', () => {
  it('counts only live dispatch workers and active automations', () => {
    const item = makeLinks([
      { kind: 'dispatch', id: 'd1', title: 'Worker 1', state: 'working', at: 1 },
      { kind: 'dispatch', id: 'd2', title: 'Worker 2', state: 'unknown', at: 2 },
      { kind: 'dispatch', id: 'd3', title: 'Worker 3', state: 'done', at: 3 },
      { kind: 'dispatch', id: 'd4', title: 'Worker 4', state: 'failed', at: 4 },
      { kind: 'automation', id: 'a1', title: 'Auto 1', active: true, at: 5 },
      { kind: 'automation', id: 'a2', title: 'Auto 2', active: false, at: 6 }
    ])

    expect(countActiveBotItemWork(item)).toEqual({
      liveWorkers: 2,
      activeAutomations: 1,
      total: 3
    })
  })

  it('aggregates across multiple items and formats done/canceled confirmation copy', () => {
    const summary = aggregateActiveBotItemWork([
      makeLinks([{ kind: 'dispatch', id: 'd1', title: 'W1', state: 'working', at: 1 }]),
      makeLinks([{ kind: 'automation', id: 'a1', title: 'A1', active: true, at: 2 }])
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
