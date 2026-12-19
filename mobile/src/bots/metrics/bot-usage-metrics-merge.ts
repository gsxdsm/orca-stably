import {
  computeCacheHitRate,
  computeCacheShare,
  type BotUsageBotEntry,
  type BotUsageDailyPoint,
  type BotUsageMetricsRange,
  type BotUsageMetricsResponse,
  type BotUsageModelBreakdown,
  type BotUsageProviderId,
  type BotUsageTokenTotals
} from '../../../../src/shared/bots/bot-usage-metrics'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import { DAY_MS, localDateKey, startOfLocalDay } from './bot-metrics-types'

export type MergedBotUsageRow = {
  target: MobileBotTarget
  entry: BotUsageBotEntry
  shareOfTokens: number
}

export type MergedDailyTokenPoint = BotUsageDailyPoint & {
  dayStartMs: number
}

export type MergedBotUsageMetrics = {
  range: BotUsageMetricsRange
  summary: BotUsageTokenTotals & { activeDays: number }
  daily: MergedDailyTokenPoint[]
  bestDay: MergedDailyTokenPoint | null
  byBot: MergedBotUsageRow[]
  byModel: (BotUsageModelBreakdown & { share: number })[]
  providersWithData: BotUsageProviderId[]
  hasAnyData: boolean
}

export type HostUsageMetricsInput = {
  hostKey: string
  response: BotUsageMetricsResponse
}

export {
  cacheHitTone,
  formatCompactTokens,
  formatUsdCost,
  type CacheHitTone
} from './bot-usage-formatters'

function emptyTotals(): BotUsageTokenTotals {
  return {
    totalTokens: 0,
    newInputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    cacheHitRate: null,
    cacheShare: null,
    estimatedCostUsd: null,
    hasPartialCost: false,
    sessions: 0,
    turns: 0
  }
}

export function mergeHostBotUsageMetrics(input: {
  hosts: readonly HostUsageMetricsInput[]
  targets: readonly MobileBotTarget[]
  range: BotUsageMetricsRange
  hostKey?: string | null
  now: number
}): MergedBotUsageMetrics {
  const { hosts, targets, range, hostKey = null, now } = input
  const scopedHosts = hostKey ? hosts.filter((h) => h.hostKey === hostKey) : hosts
  const scopedTargets = hostKey ? targets.filter((t) => t.hostKey === hostKey) : targets
  const targetByHostBot = new Map<string, MobileBotTarget>(
    scopedTargets.map((t) => [`${t.hostKey}\n${t.bot.id}`, t])
  )

  let totalTokens = 0
  let newInputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  let reasoningTokens = 0
  let knownCostUsd = 0
  let hasKnownCost = false
  let hasPartialCost = false
  let sessions = 0
  let turns = 0

  const providersSet = new Set<BotUsageProviderId>()
  const byDay = new Map<
    string,
    {
      totalTokens: number
      newInputTokens: number
      outputTokens: number
      cacheReadTokens: number
      cacheWriteTokens: number
      costUsd: number
      hasCost: boolean
    }
  >()
  const byModelMap = new Map<
    string,
    {
      model: string
      provider: BotUsageProviderId
      totalTokens: number
      newInputTokens: number
      outputTokens: number
      cacheReadTokens: number
      cacheWriteTokens: number
      reasoningTokens: number
      costUsd: number
      hasCost: boolean
      hasPartial: boolean
      sessions: number
      turns: number
    }
  >()
  const botEntryByTargetKey = new Map<string, BotUsageBotEntry>()

  for (const host of scopedHosts) {
    const { response } = host
    for (const p of response.providersWithData) {
      providersSet.add(p)
    }
    const s = response.summary
    totalTokens += s.totalTokens
    newInputTokens += s.newInputTokens
    outputTokens += s.outputTokens
    cacheReadTokens += s.cacheReadTokens
    cacheWriteTokens += s.cacheWriteTokens
    reasoningTokens += s.reasoningTokens
    sessions += s.sessions
    turns += s.turns
    if (s.estimatedCostUsd !== null) {
      knownCostUsd += s.estimatedCostUsd
      hasKnownCost = true
    }
    if (s.hasPartialCost || (s.totalTokens > 0 && s.estimatedCostUsd === null)) {
      hasPartialCost = true
    }

    for (const point of response.daily) {
      const existing = byDay.get(point.day) ?? {
        totalTokens: 0,
        newInputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0,
        hasCost: false
      }
      existing.totalTokens += point.totalTokens
      existing.newInputTokens += point.newInputTokens
      existing.outputTokens += point.outputTokens
      existing.cacheReadTokens += point.cacheReadTokens
      existing.cacheWriteTokens += point.cacheWriteTokens
      if (point.estimatedCostUsd !== null) {
        existing.costUsd += point.estimatedCostUsd
        existing.hasCost = true
      }
      byDay.set(point.day, existing)
    }

    for (const m of response.byModel) {
      const key = `${m.provider}\n${m.model}`
      const existing = byModelMap.get(key) ?? {
        model: m.model,
        provider: m.provider,
        totalTokens: 0,
        newInputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        reasoningTokens: 0,
        costUsd: 0,
        hasCost: false,
        hasPartial: false,
        sessions: 0,
        turns: 0
      }
      existing.totalTokens += m.totalTokens
      existing.newInputTokens += m.newInputTokens
      existing.outputTokens += m.outputTokens
      existing.cacheReadTokens += m.cacheReadTokens
      existing.cacheWriteTokens += m.cacheWriteTokens
      existing.reasoningTokens += m.reasoningTokens
      existing.sessions += m.sessions
      existing.turns += m.turns
      if (m.estimatedCostUsd !== null) {
        existing.costUsd += m.estimatedCostUsd
        existing.hasCost = true
      } else if (m.totalTokens > 0) {
        existing.hasPartial = true
      }
      byModelMap.set(key, existing)
    }

    for (const botEntry of response.byBot) {
      const target = targetByHostBot.get(`${host.hostKey}\n${botEntry.botId}`)
      if (target) {
        botEntryByTargetKey.set(target.key, botEntry)
      }
    }
  }

  const dayCount = range === '24h' || range === '7d' ? 7 : 14
  const todayStart = startOfLocalDay(now)
  const daily: MergedDailyTokenPoint[] = []
  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const dayStartMs = todayStart - offset * DAY_MS
    const day = localDateKey(dayStartMs)
    const bucket = byDay.get(day)
    daily.push({
      day,
      dayStartMs,
      totalTokens: bucket?.totalTokens ?? 0,
      newInputTokens: bucket?.newInputTokens ?? 0,
      outputTokens: bucket?.outputTokens ?? 0,
      cacheReadTokens: bucket?.cacheReadTokens ?? 0,
      cacheWriteTokens: bucket?.cacheWriteTokens ?? 0,
      cacheHitRate: bucket
        ? computeCacheHitRate(bucket.newInputTokens, bucket.cacheReadTokens)
        : null,
      estimatedCostUsd: bucket?.hasCost ? bucket.costUsd : null
    })
  }

  let bestDay: MergedDailyTokenPoint | null = null
  for (const point of daily) {
    if (point.totalTokens > 0 && (!bestDay || point.totalTokens > bestDay.totalTokens)) {
      bestDay = point
    }
  }

  const byBot: MergedBotUsageRow[] = scopedTargets
    .map((target) => {
      const entry: BotUsageBotEntry = botEntryByTargetKey.get(target.key) ?? {
        botId: target.bot.id,
        botName: target.bot.name,
        agent: target.bot.agent,
        summary: emptyTotals(),
        bySource: [],
        byModel: [],
        topSessions: [],
        daily: []
      }
      return {
        target,
        entry,
        shareOfTokens: totalTokens > 0 ? entry.summary.totalTokens / totalTokens : 0
      }
    })
    .sort(
      (a, b) =>
        b.entry.summary.totalTokens - a.entry.summary.totalTokens ||
        a.target.bot.name.localeCompare(b.target.bot.name)
    )

  const byModel = [...byModelMap.values()]
    .map((m) => ({
      model: m.model,
      provider: m.provider,
      totalTokens: m.totalTokens,
      newInputTokens: m.newInputTokens,
      outputTokens: m.outputTokens,
      cacheReadTokens: m.cacheReadTokens,
      cacheWriteTokens: m.cacheWriteTokens,
      reasoningTokens: m.reasoningTokens,
      cacheHitRate: computeCacheHitRate(m.newInputTokens, m.cacheReadTokens),
      cacheShare: computeCacheShare(m.newInputTokens, m.cacheReadTokens, m.cacheWriteTokens),
      estimatedCostUsd: m.hasCost ? m.costUsd : null,
      hasPartialCost: m.hasCost && m.hasPartial,
      sessions: m.sessions,
      turns: m.turns,
      share: totalTokens > 0 ? m.totalTokens / totalTokens : 0
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens)

  const activeDays = [...byDay.values()].filter((d) => d.totalTokens > 0).length

  return {
    range,
    summary: {
      totalTokens,
      newInputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      reasoningTokens,
      cacheHitRate: computeCacheHitRate(newInputTokens, cacheReadTokens),
      cacheShare: computeCacheShare(newInputTokens, cacheReadTokens, cacheWriteTokens),
      estimatedCostUsd: hasKnownCost ? knownCostUsd : null,
      hasPartialCost: hasKnownCost && hasPartialCost,
      sessions,
      turns,
      activeDays
    },
    daily,
    bestDay,
    byBot,
    byModel,
    providersWithData: [...providersSet],
    hasAnyData: totalTokens > 0
  }
}
