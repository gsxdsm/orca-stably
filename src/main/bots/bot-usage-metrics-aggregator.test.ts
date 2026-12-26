import { describe, expect, it } from 'vitest'
import { computeCacheHitRate, computeCacheShare } from '../../shared/bots/bot-usage-metrics'
import {
  aggregateBotUsageMetrics,
  type BotAttributionTarget,
  type NormalizedUsageSession
} from './bot-usage-metrics-aggregator'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-19T12:00:00Z').getTime()

function makeBot(id: string, name: string): BotAttributionTarget {
  return {
    botId: id,
    botName: name,
    agent: 'claude',
    homeWorkspaceId: `folder:${id}`,
    chatSessions: new Map([
      [`${id}-home-sess`, { title: 'Home', source: 'home' }],
      [`${id}-side-sess`, { title: 'Debug cache loop', source: 'chat' }]
    ]),
    automationSessions: new Map([[`${id}-auto-sess`, 'Hourly check']]),
    workerSessions: new Map([[`${id}-worker-sess`, 'Fix mobile metrics']]),
    workerWorktreeIds: new Set([`wt-${id}-1`])
  }
}

function makeSession(
  overrides: Partial<NormalizedUsageSession> & { sessionId: string }
): NormalizedUsageSession {
  const newInputTokens = overrides.newInputTokens ?? 1_000
  const outputTokens = overrides.outputTokens ?? 500
  const cacheReadTokens = overrides.cacheReadTokens ?? 9_000
  const cacheWriteTokens = overrides.cacheWriteTokens ?? 2_000
  return {
    provider: overrides.provider ?? 'claude',
    sessionId: overrides.sessionId,
    lastActiveAt: overrides.lastActiveAt ?? new Date(NOW - 3_600_000).toISOString(),
    lastActiveMs: overrides.lastActiveMs ?? NOW - 3_600_000,
    dayKey: overrides.dayKey ?? '2026-12-19',
    model: overrides.model ?? 'claude-sonnet-4-6',
    projectLabel: overrides.projectLabel ?? 'Orca',
    worktreeIds: overrides.worktreeIds ?? [],
    newInputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    reasoningTokens: overrides.reasoningTokens ?? 0,
    totalTokens:
      overrides.totalTokens ?? newInputTokens + outputTokens + cacheReadTokens + cacheWriteTokens,
    estimatedCostUsd: overrides.estimatedCostUsd ?? 0.42,
    turns: overrides.turns ?? 10
  }
}

describe('cache hit rate & cache share formulas', () => {
  it('matches desktop Claude cacheReuseRate and UsageOverviewPane cacheShare', () => {
    // 9k cache read, 1k new input, 2k cache write:
    // hit rate = 9000 / (1000 + 9000) = 0.90
    // cache share = (9000 + 2000) / (1000 + 9000 + 2000) = 11/12
    expect(computeCacheHitRate(1_000, 9_000)).toBeCloseTo(0.9, 6)
    expect(computeCacheShare(1_000, 9_000, 2_000)).toBeCloseTo(11 / 12, 6)
    expect(computeCacheHitRate(0, 0)).toBeNull()
    expect(computeCacheShare(0, 0, 0)).toBeNull()
  })
})

describe('aggregateBotUsageMetrics', () => {
  it('attributes sessions to bots by sessionId and worktreeId and breaks down by source and top consumers', () => {
    const botA = makeBot('bot-a', 'Orca Coordinator')
    const botB = makeBot('bot-b', 'HA Bot')

    const sessions: NormalizedUsageSession[] = [
      makeSession({
        sessionId: 'bot-a-home-sess',
        newInputTokens: 2_000,
        cacheReadTokens: 18_000,
        cacheWriteTokens: 1_000,
        outputTokens: 1_000,
        estimatedCostUsd: 0.5
      }),
      makeSession({
        sessionId: 'bot-a-auto-sess',
        newInputTokens: 5_000,
        cacheReadTokens: 5_000,
        cacheWriteTokens: 0,
        outputTokens: 1_000,
        estimatedCostUsd: 0.25
      }),
      // Attributed via workerWorktreeIds fallback
      makeSession({
        sessionId: 'unlisted-worker-sess',
        provider: 'codex',
        model: 'gpt-5.3-codex',
        worktreeIds: ['wt-bot-a-1'],
        newInputTokens: 1_000,
        cacheReadTokens: 3_000,
        cacheWriteTokens: 0,
        outputTokens: 500,
        estimatedCostUsd: 0.1
      }),
      // Unrelated non-bot session must be ignored
      makeSession({
        sessionId: 'personal-session',
        worktreeIds: ['wt-personal'],
        newInputTokens: 99_000,
        cacheReadTokens: 0
      }),
      // Older session outside 7d window
      makeSession({
        sessionId: 'bot-b-home-sess',
        lastActiveAt: new Date(NOW - 15 * DAY).toISOString(),
        lastActiveMs: NOW - 15 * DAY,
        dayKey: '2026-12-04',
        newInputTokens: 1_000,
        cacheReadTokens: 4_000,
        estimatedCostUsd: 0.2
      })
    ]

    const result = aggregateBotUsageMetrics({
      bots: [botA, botB],
      sessions,
      range: '7d',
      now: NOW
    })

    expect(result.summary.sessions).toBe(3)
    expect(result.summary.newInputTokens).toBe(8_000)
    expect(result.summary.cacheReadTokens).toBe(26_000)
    expect(result.summary.cacheHitRate).toBeCloseTo(26_000 / 34_000, 6)
    expect(result.summary.estimatedCostUsd).toBeCloseTo(0.85, 6)
    expect(result.providersWithData.sort()).toEqual(['claude', 'codex'])

    // Bot A leads with 3 sessions; Bot B has 0 in 7d window
    expect(result.byBot[0]?.botId).toBe('bot-a')
    expect(result.byBot[0]?.bySource.map((s) => s.source)).toEqual(['home', 'automation', 'worker'])
    expect(result.byBot[0]?.topSessions[0]?.title).toBe('Home')
    expect(result.byBot[0]?.topSessions[0]?.cacheHitRate).toBeCloseTo(0.9, 6)
    expect(result.byBot[0]?.topSessions[1]?.title).toBe('Hourly check')
    expect(result.byBot[0]?.topSessions[1]?.cacheHitRate).toBeCloseTo(0.5, 6)
    expect(result.byBot[1]?.botId).toBe('bot-b')
    expect(result.byBot[1]?.summary.totalTokens).toBe(0)
  })
})
