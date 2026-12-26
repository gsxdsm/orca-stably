import { describe, expect, it } from 'vitest'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import {
  BOT_WORKSPACE_TASKS_DEFAULT_WIDTH,
  BOT_WORKSPACE_TASKS_MAX_WIDTH,
  BOT_WORKSPACE_TASKS_MIN_WIDTH,
  bucketBotWorkspaceItems,
  clampBotWorkspaceColumnWidth
} from './bot-workspace-tasks-model'

const NOW = 1_700_000_000_000

function makeItem(overrides: Partial<BotItem> & { uid: string; number: number }): BotItem {
  return {
    title: `Item ${overrides.number}`,
    status: 'planned',
    createdAt: NOW - 60_000,
    updatedAt: NOW - 10_000,
    lastActivityAt: NOW - 10_000,
    version: 1,
    chat: { id: 'chat-1', kind: 'home' },
    links: [],
    ...overrides
  } as BotItem
}

describe('bucketBotWorkspaceItems', () => {
  it('groups items by status, counts open + live workers, and sorts newest first', () => {
    const items: BotItem[] = [
      makeItem({ uid: 'p1', number: 1, status: 'planned', lastActivityAt: NOW - 5_000 }),
      makeItem({
        uid: 'w1',
        number: 2,
        status: 'working',
        lastActivityAt: NOW - 4_000,
        links: [
          {
            kind: 'dispatch',
            ref: 'ctx_live_1',
            latest: null,
            title: 'Agent',
            state: 'working',
            host: 'local',
            startedAt: NOW - 5_000,
            settledAt: null,
            report: null,
            pr: null
          }
        ]
      }),
      makeItem({ uid: 'w2', number: 3, status: 'working', lastActivityAt: NOW - 1_000 }),
      makeItem({ uid: 'n1', number: 4, status: 'needs_you', lastActivityAt: NOW - 2_000 }),
      makeItem({ uid: 'wt1', number: 5, status: 'waiting', lastActivityAt: NOW - 3_000 }),
      makeItem({
        uid: 'sn1',
        number: 6,
        status: 'planned',
        snoozedUntil: NOW + 60_000
      }),
      makeItem({ uid: 'd1', number: 7, status: 'done', lastActivityAt: NOW - 500 })
    ]

    const buckets = bucketBotWorkspaceItems(items, '', NOW)
    expect(buckets.needsYou.map((i) => i.uid)).toEqual(['n1'])
    expect(buckets.working.map((i) => i.uid)).toEqual(['w2', 'w1'])
    expect(buckets.waiting.map((i) => i.uid)).toEqual(['wt1'])
    expect(buckets.planned.map((i) => i.uid)).toEqual(['p1'])
    expect(buckets.snoozed.map((i) => i.uid)).toEqual(['sn1'])
    expect(buckets.closed.map((i) => i.uid)).toEqual(['d1'])
    expect(buckets.totalOpen).toBe(5)
    expect(buckets.liveWorkerCount).toBe(1)
  })

  it('filters by title, number, and description', () => {
    const items: BotItem[] = [
      makeItem({ uid: 'a', number: 42, title: 'Deploy relay', status: 'working' }),
      makeItem({
        uid: 'b',
        number: 43,
        title: 'Audit logs',
        description: 'Check orca-ha metrics',
        status: 'planned'
      })
    ]

    expect(bucketBotWorkspaceItems(items, '#42', NOW).working.map((i) => i.uid)).toEqual(['a'])
    expect(bucketBotWorkspaceItems(items, 'orca-ha', NOW).planned.map((i) => i.uid)).toEqual(['b'])
  })
})

describe('clampBotWorkspaceColumnWidth', () => {
  it('clamps width to valid bounds and handles non-finite input', () => {
    expect(clampBotWorkspaceColumnWidth(100)).toBe(BOT_WORKSPACE_TASKS_MIN_WIDTH)
    expect(clampBotWorkspaceColumnWidth(999)).toBe(BOT_WORKSPACE_TASKS_MAX_WIDTH)
    expect(clampBotWorkspaceColumnWidth(420.4)).toBe(420)
    expect(clampBotWorkspaceColumnWidth(Number.NaN)).toBe(BOT_WORKSPACE_TASKS_DEFAULT_WIDTH)
  })
})
