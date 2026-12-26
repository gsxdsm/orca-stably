import { describe, expect, it } from 'vitest'
import type { BotItem, BotItemLinkView } from '../../../../src/shared/bots/items/bot-items'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import type { MobileBotMachine, MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import {
  computeBotMetrics,
  formatMetricsDuration,
  formatMetricsPercent,
  localDateKey
} from './bot-metrics-model'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const NOW = new Date('2026-12-19T12:00:00').getTime()

function makeTarget(overrides: {
  id: string
  name: string
  agent?: string
  hostKey?: string
  executionHost?: ExecutionHostId
  hostName?: string
  needsYou?: number
}): MobileBotTarget {
  const hostKey = overrides.hostKey ?? 'host-1\nlocal'
  return {
    key: `${hostKey}\n${overrides.id}`,
    hostKey,
    pairedHostId: 'host-1',
    executionHost: overrides.executionHost ?? LOCAL_EXECUTION_HOST_ID,
    hostName: overrides.hostName ?? 'Mac Studio',
    bot: {
      id: overrides.id,
      name: overrides.name,
      agent: (overrides.agent ?? 'claude') as MobileBotTarget['bot']['agent'],
      folderWorkspaceId: `ws-${overrides.id}`,
      paused: false
    } as MobileBotTarget['bot'],
    client: null,
    online: true,
    needsYou: overrides.needsYou ?? 0
  }
}

function makeItem(
  overrides: Partial<BotItem> & { uid: string; status: BotItem['status'] }
): BotItem {
  return {
    uid: overrides.uid,
    number: overrides.number ?? 1,
    owner: { botId: 'bot-1', name: 'Orca Bot' },
    title: overrides.title ?? 'Task',
    description: null,
    doneMeans: null,
    status: overrides.status,
    chat: { id: 'chat-1', kind: 'home', title: null },
    madeBy: null,
    question: null,
    closeNote: null,
    wait: null,
    links: overrides.links ?? [],
    version: 1,
    lastEventId: 'e1',
    othersLastEventId: 'e1',
    snoozedUntil: null,
    lastActivityAt: overrides.lastActivityAt ?? NOW - 2 * HOUR,
    createdAt: overrides.createdAt ?? NOW - 3 * HOUR,
    updatedAt: overrides.updatedAt ?? NOW - 2 * HOUR,
    closedAt: overrides.closedAt ?? (overrides.status === 'done' ? NOW - HOUR : null)
  }
}

function makeEntry(target: MobileBotTarget, item: BotItem): BotTaskRowEntry {
  return {
    compositeKey: `${target.hostKey}\n${item.uid}`,
    item,
    target,
    unseen: false
  }
}

describe('computeBotMetrics', () => {
  const haExecutionHost = toRuntimeExecutionHostId('orca-ha')
  const botMac = makeTarget({
    id: 'bot-mac',
    name: 'Studio Bot',
    agent: 'claude',
    hostKey: 'h1\nlocal',
    hostName: 'Mac Studio',
    needsYou: 1
  })
  const botHa = makeTarget({
    id: 'bot-ha',
    name: 'HA Bot',
    agent: 'codex',
    hostKey: 'h1\norca-ha',
    executionHost: haExecutionHost,
    hostName: 'orca-ha'
  })
  const machines: MobileBotMachine[] = [
    {
      hostKey: 'h1\nlocal',
      pairedHostId: 'h1',
      executionHost: LOCAL_EXECUTION_HOST_ID,
      hostName: 'Mac Studio',
      online: true,
      botCount: 1
    },
    {
      hostKey: 'h1\norca-ha',
      pairedHostId: 'h1',
      executionHost: haExecutionHost,
      hostName: 'orca-ha',
      online: true,
      botCount: 1
    }
  ]

  it('aggregates items, deduplicated worker chains, PRs, and agent breakdown across hosts', () => {
    const linksA: BotItemLinkView[] = [
      // Two links in the same follow-up chain (latest='d2') should count as one worker
      {
        kind: 'dispatch',
        ref: 'd1',
        latest: 'd2',
        title: 'step 1',
        state: 'completed',
        agent: 'claude',
        host: 'Mac Studio',
        startedAt: NOW - 40 * 60_000,
        settledAt: NOW - 30 * 60_000,
        report: null,
        pr: {
          shown: true,
          ref: 'org/repo#10',
          number: 10,
          url: 'https://example.com/10',
          state: 'merged',
          checks: null,
          review: null,
          checkedAt: NOW
        }
      },
      {
        kind: 'dispatch',
        ref: 'd2',
        latest: 'd2',
        title: 'step 2',
        state: 'completed',
        agent: 'claude',
        host: 'Mac Studio',
        startedAt: NOW - 40 * 60_000,
        settledAt: NOW - 30 * 60_000,
        report: null,
        pr: {
          shown: true,
          ref: 'org/repo#10',
          number: 10,
          url: 'https://example.com/10',
          state: 'merged',
          checks: null,
          review: null,
          checkedAt: NOW
        }
      },
      {
        kind: 'dispatch',
        ref: 'd3',
        latest: null,
        title: 'failed attempt',
        state: 'failed',
        agent: 'codex',
        host: 'Mac Studio',
        startedAt: NOW - 20 * 60_000,
        settledAt: NOW - 15 * 60_000,
        report: null,
        pr: null
      }
    ]
    const linksB: BotItemLinkView[] = [
      {
        kind: 'dispatch',
        ref: 'd4',
        latest: null,
        title: 'active worker',
        state: 'working',
        agent: 'antigravity',
        host: 'orca-ha',
        startedAt: NOW - 5 * 60_000,
        settledAt: null,
        report: null,
        pr: null
      },
      {
        kind: 'pr',
        ref: 'org/repo#11',
        pr: {
          shown: true,
          ref: 'org/repo#11',
          number: 11,
          url: 'https://example.com/11',
          state: 'open',
          checks: null,
          review: null,
          checkedAt: NOW
        }
      }
    ]

    const entries: BotTaskRowEntry[] = [
      makeEntry(
        botMac,
        makeItem({ uid: 'i1', status: 'done', links: linksA, lastActivityAt: NOW - 2 * HOUR })
      ),
      makeEntry(
        botMac,
        makeItem({ uid: 'i2', status: 'needs_you', lastActivityAt: NOW - 1 * HOUR })
      ),
      makeEntry(
        botMac,
        makeItem({
          uid: 'i3',
          status: 'canceled',
          lastActivityAt: NOW - 3 * DAY,
          closedAt: NOW - 3 * DAY
        })
      ),
      makeEntry(
        botHa,
        makeItem({ uid: 'i4', status: 'working', links: linksB, lastActivityAt: NOW - 10 * 60_000 })
      )
    ]

    const snapshot = computeBotMetrics({
      targets: [botMac, botHa],
      machines,
      entries,
      range: '7d',
      now: NOW
    })

    expect(snapshot.hasAnyData).toBe(true)
    expect(snapshot.summary.totalItems).toBe(4)
    expect(snapshot.summary.openItems).toBe(2)
    expect(snapshot.summary.workingItems).toBe(1)
    expect(snapshot.summary.needsYouItems).toBe(1)
    expect(snapshot.summary.doneItems).toBe(1)
    expect(snapshot.summary.canceledItems).toBe(1)
    expect(snapshot.summary.completionRate).toBe(0.5)

    // 3 deduplicated workers: d1/d2 (completed, 10m), d3 (failed, 5m), d4 (working, 5m)
    expect(snapshot.summary.workers.total).toBe(3)
    expect(snapshot.summary.workers.active).toBe(1)
    expect(snapshot.summary.workers.completed).toBe(1)
    expect(snapshot.summary.workers.failed).toBe(1)
    expect(snapshot.summary.workers.successRate).toBe(0.5)
    expect(snapshot.summary.workers.totalDurationMs).toBe(20 * 60_000)

    // 2 unique PRs: #10 merged, #11 open
    expect(snapshot.summary.prs).toEqual({ total: 2, open: 1, merged: 1, closed: 0 })

    // Per-bot sorted by totalItems descending
    expect(snapshot.byBot.map((b) => b.target.bot.id)).toEqual(['bot-mac', 'bot-ha'])
    expect(snapshot.byBot[0]?.shareOfItems).toBe(0.75)

    // Per-agent breakdown has claude, codex, antigravity
    expect(snapshot.byAgent.map((a) => a.agent).sort()).toEqual(['antigravity', 'claude', 'codex'])

    // Per-host breakdown has both Mac Studio and orca-ha
    expect(snapshot.byHost.map((h) => h.hostName)).toEqual(['Mac Studio', 'orca-ha'])
    expect(snapshot.byHost[0]?.doneItems).toBe(1)
    expect(snapshot.byHost[1]?.activeWorkers).toBe(1)

    // Daily series covers 7 days ending today with bestDay set to today
    expect(snapshot.dailySeries).toHaveLength(7)
    expect(snapshot.bestDay?.dateKey).toBe(localDateKey(NOW))
  })

  it('filters by time range and flags entries outside range', () => {
    const entries = [
      makeEntry(
        botMac,
        makeItem({
          uid: 'old',
          status: 'done',
          lastActivityAt: NOW - 10 * DAY,
          createdAt: NOW - 11 * DAY,
          updatedAt: NOW - 10 * DAY,
          closedAt: NOW - 10 * DAY
        })
      )
    ]

    const in24h = computeBotMetrics({
      targets: [botMac],
      machines,
      entries,
      range: '24h',
      now: NOW
    })
    expect(in24h.hasAnyData).toBe(false)
    expect(in24h.hasAnyEntriesOutsideRange).toBe(true)

    const in30d = computeBotMetrics({
      targets: [botMac],
      machines,
      entries,
      range: '30d',
      now: NOW
    })
    expect(in30d.hasAnyData).toBe(true)
    expect(in30d.summary.doneItems).toBe(1)
  })

  it('scopes by hostKey and botKey independently', () => {
    const entries = [
      makeEntry(botMac, makeItem({ uid: 'i1', status: 'working' })),
      makeEntry(botHa, makeItem({ uid: 'i2', status: 'done' }))
    ]

    const haOnly = computeBotMetrics({
      targets: [botMac, botHa],
      machines,
      entries,
      range: 'all',
      hostKey: 'h1\norca-ha',
      now: NOW
    })
    expect(haOnly.summary.totalItems).toBe(1)
    expect(haOnly.summary.doneItems).toBe(1)
    expect(haOnly.byBot).toHaveLength(1)
    expect(haOnly.byBot[0]?.target.bot.id).toBe('bot-ha')
  })
})

describe('formatters', () => {
  it('formats durations cleanly across units', () => {
    expect(formatMetricsDuration(null)).toBe('—')
    expect(formatMetricsDuration(42_000)).toBe('42s')
    expect(formatMetricsDuration(5 * 60_000)).toBe('5m')
    expect(formatMetricsDuration(135 * 60_000)).toBe('2h 15m')
    expect(formatMetricsDuration(28 * HOUR)).toBe('1d 4h')
  })

  it('formats percentages safely', () => {
    expect(formatMetricsPercent(null)).toBe('—')
    expect(formatMetricsPercent(0)).toBe('0%')
    expect(formatMetricsPercent(0.876)).toBe('88%')
    expect(formatMetricsPercent(1)).toBe('100%')
  })
})
