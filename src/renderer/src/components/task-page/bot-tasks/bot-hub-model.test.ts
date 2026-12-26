import { describe, expect, it } from 'vitest'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { buildBotHubRoster, buildNeedsYouDecisionCards } from './bot-hub-model'
import type { BotTaskEntry } from './bot-tasks-filtering'

const REMOTE_HOST = 'runtime:env-orca-ha' as ExecutionHostId
const NOW = 1_700_000_000_000

function makeBot(id: string, name: string, hostId: ExecutionHostId): Bot {
  return {
    id,
    hostId,
    name,
    agent: 'claude',
    workspaceId: `ws-${id}`
  } as unknown as Bot
}

function makeItem(overrides: Partial<BotItem> & { uid: string; number: number }): BotItem {
  return {
    title: `Task ${overrides.number}`,
    status: 'working',
    createdAt: NOW - 60_000,
    updatedAt: NOW - 10_000,
    lastActivityAt: NOW - 10_000,
    version: 1,
    chat: { id: 'chat-1', kind: 'home' },
    links: [],
    ...overrides
  } as BotItem
}

function makeEntry(bot: Bot, item: BotItem, hostLabel: string | null): BotTaskEntry {
  return {
    key: `${bot.hostId}\0${item.uid}`,
    botKey: botRefKey(bot),
    bot,
    hostLabel,
    item
  }
}

describe('buildBotHubRoster', () => {
  it('globally sorts bots across machines by Needs you, live/active work, recency, then name and dedupes', () => {
    const localIdle = makeBot('b-idle', 'Alpha', LOCAL_EXECUTION_HOST_ID)
    const remoteNeeds = makeBot('b-needs', 'Zed', REMOTE_HOST)
    const localWorking = makeBot('b-work', 'Nova', LOCAL_EXECUTION_HOST_ID)
    const remoteLive = makeBot('b-live', 'Pulse', REMOTE_HOST)

    const entries: BotTaskEntry[] = [
      makeEntry(
        remoteNeeds,
        makeItem({ uid: 'u1', number: 1, status: 'needs_you', lastActivityAt: NOW - 5_000 }),
        'orca-ha'
      ),
      makeEntry(
        localWorking,
        makeItem({ uid: 'u2', number: 2, status: 'working', lastActivityAt: NOW - 2_000 }),
        'This Mac'
      ),
      makeEntry(
        remoteLive,
        makeItem({
          uid: 'u3',
          number: 3,
          status: 'working',
          lastActivityAt: NOW - 3_000,
          links: [
            {
              kind: 'dispatch',
              ref: 'ctx_live_1',
              latest: null,
              title: 'Worker',
              state: 'working',
              host: 'orca-ha',
              startedAt: NOW - 5_000,
              settledAt: null,
              report: null,
              pr: null
            }
          ]
        }),
        'orca-ha'
      ),
      makeEntry(
        localIdle,
        makeItem({ uid: 'u4', number: 4, status: 'done', lastActivityAt: NOW - 1_000 }),
        'This Mac'
      )
    ]

    const hostLabels = new Map<ExecutionHostId, string>([
      [LOCAL_EXECUTION_HOST_ID, 'This Mac'],
      [REMOTE_HOST, 'orca-ha']
    ])

    const roster = buildBotHubRoster({
      bots: [localIdle, remoteNeeds, remoteNeeds, localWorking, remoteLive],
      entries,
      hostLabels,
      offlineHostIds: new Set<ExecutionHostId>(),
      now: NOW
    })

    expect(roster.map((r) => r.bot.id)).toEqual(['b-needs', 'b-live', 'b-work', 'b-idle'])
    expect(roster[0]).toMatchObject({
      hostLabel: 'orca-ha',
      needsYouCount: 1,
      openCount: 1
    })
    expect(roster[1]).toMatchObject({
      liveWorkerCount: 1,
      workingCount: 1
    })
    expect(roster[3]).toMatchObject({
      openCount: 0
    })
  })
})

describe('buildNeedsYouDecisionCards', () => {
  it('extracts single-decision quick-reply options with recommended marker and excludes snoozed items', () => {
    const bot = makeBot('b1', 'Chief', LOCAL_EXECUTION_HOST_ID)
    const activeNeeds = makeEntry(
      bot,
      makeItem({
        uid: 'u-ask',
        number: 12,
        status: 'needs_you',
        lastActivityAt: NOW - 1_000,
        question: {
          eventId: 'ev-1',
          text: 'Ship to prod?',
          gist: 'Ship to prod?',
          decisions: [
            {
              question: 'Deploy now or wait for CI?',
              replies: [
                { label: 'Deploy now', detail: 'Green on staging', recommended: true },
                { label: 'Wait for CI', recommended: false }
              ]
            }
          ]
        }
      }),
      'This Mac'
    )
    const snoozedNeeds = makeEntry(
      bot,
      makeItem({
        uid: 'u-snoozed',
        number: 13,
        status: 'needs_you',
        snoozedUntil: NOW + 60_000
      }),
      'This Mac'
    )
    const workingItem = makeEntry(
      bot,
      makeItem({ uid: 'u-work', number: 14, status: 'working' }),
      'This Mac'
    )

    const cards = buildNeedsYouDecisionCards([snoozedNeeds, workingItem, activeNeeds], NOW)
    expect(cards).toHaveLength(1)
    expect(cards[0]).toMatchObject({
      prompt: 'Deploy now or wait for CI?',
      questionId: 'ev-1',
      multiDecision: false,
      options: [
        { label: 'Deploy now', detail: 'Green on staging', recommended: true },
        { label: 'Wait for CI', recommended: false }
      ]
    })
  })
})
