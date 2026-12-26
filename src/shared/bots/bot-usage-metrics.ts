import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export const BOT_USAGE_METRICS_RANGES = ['24h', '7d', '30d', '90d', 'all'] as const
export type BotUsageMetricsRange = (typeof BOT_USAGE_METRICS_RANGES)[number]

export const BOT_USAGE_SOURCE_KINDS = ['home', 'chat', 'automation', 'worker'] as const
export type BotUsageSourceKind = (typeof BOT_USAGE_SOURCE_KINDS)[number]

export const BOT_USAGE_PROVIDERS = ['claude', 'codex', 'opencode', 'muse'] as const
export type BotUsageProviderId = (typeof BOT_USAGE_PROVIDERS)[number]

export const BotUsageMetricsParamsSchema = lazyZodSchema(() =>
  z.object({
    range: z.enum(BOT_USAGE_METRICS_RANGES).optional(),
    botId: z.string().min(1).max(256).optional()
  })
)

export type BotUsageTokenTotals = {
  totalTokens: number
  newInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  reasoningTokens: number
  /** Desktop Claude/unified cache hit rate: cacheRead / (newInput + cacheRead). */
  cacheHitRate: number | null
  /** Desktop UsageOverviewPane cache share: (cacheRead + cacheWrite) / (newInput + cacheRead + cacheWrite). */
  cacheShare: number | null
  estimatedCostUsd: number | null
  hasPartialCost: boolean
  sessions: number
  turns: number
}

export type BotUsageSourceBreakdown = BotUsageTokenTotals & {
  source: BotUsageSourceKind
}

export type BotUsageModelBreakdown = BotUsageTokenTotals & {
  model: string
  provider: BotUsageProviderId
}

export type BotUsageSessionItem = {
  sessionId: string
  title: string
  source: BotUsageSourceKind
  provider: BotUsageProviderId
  model: string | null
  lastActiveAt: string
  totalTokens: number
  newInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  cacheHitRate: number | null
  estimatedCostUsd: number | null
  turns: number
}

export type BotUsageDailyPoint = {
  day: string
  totalTokens: number
  newInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  cacheHitRate: number | null
  estimatedCostUsd: number | null
}

export type BotUsageBotEntry = {
  botId: string
  botName: string
  agent: string
  summary: BotUsageTokenTotals
  bySource: BotUsageSourceBreakdown[]
  byModel: BotUsageModelBreakdown[]
  topSessions: BotUsageSessionItem[]
  daily: BotUsageDailyPoint[]
}

export type BotUsageMetricsResponse = {
  range: BotUsageMetricsRange
  generatedAt: number
  summary: BotUsageTokenTotals & { activeDays: number }
  daily: BotUsageDailyPoint[]
  byBot: BotUsageBotEntry[]
  byModel: BotUsageModelBreakdown[]
  providersWithData: BotUsageProviderId[]
}

/** Exact desktop cache hit rate formula: cacheRead / (newInput + cacheRead). */
export function computeCacheHitRate(
  newInputTokens: number,
  cacheReadTokens: number
): number | null {
  const denom = newInputTokens + cacheReadTokens
  return denom > 0 ? cacheReadTokens / denom : null
}

/** Exact desktop UsageOverviewPane cache share formula: (cacheRead + cacheWrite) / (newInput + cacheRead + cacheWrite). */
export function computeCacheShare(
  newInputTokens: number,
  cacheReadTokens: number,
  cacheWriteTokens: number
): number | null {
  const cacheTokens = cacheReadTokens + cacheWriteTokens
  const denom = newInputTokens + cacheTokens
  return denom > 0 ? cacheTokens / denom : null
}
