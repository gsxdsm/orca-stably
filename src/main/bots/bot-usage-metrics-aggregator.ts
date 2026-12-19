import {
  computeCacheHitRate,
  computeCacheShare,
  type BotUsageBotEntry,
  type BotUsageDailyPoint,
  type BotUsageMetricsRange,
  type BotUsageMetricsResponse,
  type BotUsageModelBreakdown,
  type BotUsageProviderId,
  type BotUsageSessionItem,
  type BotUsageSourceBreakdown,
  type BotUsageSourceKind,
  type BotUsageTokenTotals
} from '../../shared/bots/bot-usage-metrics'

const DAY_MS = 24 * 60 * 60 * 1000
const TOP_SESSIONS_LIMIT = 15

const RANGE_MS: Record<Exclude<BotUsageMetricsRange, 'all'>, number> = {
  '24h': DAY_MS,
  '7d': 7 * DAY_MS,
  '30d': 30 * DAY_MS,
  '90d': 90 * DAY_MS
}

export type BotAttributionTarget = {
  botId: string
  botName: string
  agent: string
  homeWorkspaceId: string
  /** Provider session ID -> { title, source } from bot chat tabs. */
  chatSessions: Map<string, { title: string; source: BotUsageSourceKind }>
  /** Provider session ID -> automation name from automation runs. */
  automationSessions: Map<string, string>
  /** Provider session ID -> worker title from orchestration dispatches. */
  workerSessions: Map<string, string>
  /** Worktree IDs belonging to workers spawned by this bot. */
  workerWorktreeIds: Set<string>
}

export type NormalizedUsageSession = {
  provider: BotUsageProviderId
  sessionId: string
  lastActiveAt: string
  lastActiveMs: number
  dayKey: string
  model: string | null
  projectLabel: string | null
  worktreeIds: string[]
  newInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  reasoningTokens: number
  totalTokens: number
  estimatedCostUsd: number | null
  turns: number
}

type TotalsAcc = {
  totalTokens: number
  newInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  reasoningTokens: number
  knownCostUsd: number
  hasKnownCost: boolean
  hasPartialCost: boolean
  sessions: number
  turns: number
}

function createTotalsAcc(): TotalsAcc {
  return {
    totalTokens: 0,
    newInputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    reasoningTokens: 0,
    knownCostUsd: 0,
    hasKnownCost: false,
    hasPartialCost: false,
    sessions: 0,
    turns: 0
  }
}

function addSessionToAcc(acc: TotalsAcc, session: NormalizedUsageSession): void {
  acc.totalTokens += session.totalTokens
  acc.newInputTokens += session.newInputTokens
  acc.outputTokens += session.outputTokens
  acc.cacheReadTokens += session.cacheReadTokens
  acc.cacheWriteTokens += session.cacheWriteTokens
  acc.reasoningTokens += session.reasoningTokens
  acc.sessions += 1
  acc.turns += session.turns
  if (session.estimatedCostUsd !== null && Number.isFinite(session.estimatedCostUsd)) {
    acc.knownCostUsd += session.estimatedCostUsd
    acc.hasKnownCost = true
  } else if (session.totalTokens > 0) {
    acc.hasPartialCost = true
  }
}

function finalizeTotals(acc: TotalsAcc): BotUsageTokenTotals {
  return {
    totalTokens: acc.totalTokens,
    newInputTokens: acc.newInputTokens,
    outputTokens: acc.outputTokens,
    cacheReadTokens: acc.cacheReadTokens,
    cacheWriteTokens: acc.cacheWriteTokens,
    reasoningTokens: acc.reasoningTokens,
    cacheHitRate: computeCacheHitRate(acc.newInputTokens, acc.cacheReadTokens),
    cacheShare: computeCacheShare(acc.newInputTokens, acc.cacheReadTokens, acc.cacheWriteTokens),
    estimatedCostUsd: acc.hasKnownCost ? acc.knownCostUsd : null,
    hasPartialCost: acc.hasKnownCost && acc.hasPartialCost,
    sessions: acc.sessions,
    turns: acc.turns
  }
}

function attributeSession(
  session: NormalizedUsageSession,
  bots: readonly BotAttributionTarget[]
): { bot: BotAttributionTarget; source: BotUsageSourceKind; title: string } | null {
  for (const bot of bots) {
    const chat = bot.chatSessions.get(session.sessionId)
    if (chat) {
      return { bot, source: chat.source, title: chat.title }
    }
    const autoName = bot.automationSessions.get(session.sessionId)
    if (autoName) {
      return { bot, source: 'automation', title: autoName }
    }
    const workerTitle = bot.workerSessions.get(session.sessionId)
    if (workerTitle) {
      return { bot, source: 'worker', title: workerTitle }
    }
  }
  for (const bot of bots) {
    if (session.worktreeIds.includes(bot.homeWorkspaceId)) {
      return { bot, source: 'chat', title: session.projectLabel || `${bot.botName} chat` }
    }
    if (session.worktreeIds.some((id) => bot.workerWorktreeIds.has(id))) {
      return { bot, source: 'worker', title: session.projectLabel || 'Worker session' }
    }
  }
  return null
}

function buildDailyPoints(byDay: Map<string, TotalsAcc>): BotUsageDailyPoint[] {
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, acc]) => ({
      day,
      totalTokens: acc.totalTokens,
      newInputTokens: acc.newInputTokens,
      outputTokens: acc.outputTokens,
      cacheReadTokens: acc.cacheReadTokens,
      cacheWriteTokens: acc.cacheWriteTokens,
      cacheHitRate: computeCacheHitRate(acc.newInputTokens, acc.cacheReadTokens),
      estimatedCostUsd: acc.hasKnownCost ? acc.knownCostUsd : null
    }))
}

function addDaily(map: Map<string, TotalsAcc>, session: NormalizedUsageSession): void {
  let dAcc = map.get(session.dayKey)
  if (!dAcc) {
    dAcc = createTotalsAcc()
    map.set(session.dayKey, dAcc)
  }
  addSessionToAcc(dAcc, session)
}

function addModel(
  map: Map<string, { model: string; provider: BotUsageProviderId; acc: TotalsAcc }>,
  session: NormalizedUsageSession
): void {
  const modelName = session.model || 'Unknown'
  const modelKey = `${session.provider}\n${modelName}`
  let entry = map.get(modelKey)
  if (!entry) {
    entry = { model: modelName, provider: session.provider, acc: createTotalsAcc() }
    map.set(modelKey, entry)
  }
  addSessionToAcc(entry.acc, session)
}

export function aggregateBotUsageMetrics(input: {
  bots: readonly BotAttributionTarget[]
  sessions: readonly NormalizedUsageSession[]
  range: BotUsageMetricsRange
  botId?: string | null
  now: number
}): BotUsageMetricsResponse {
  const { bots, sessions, range, botId = null, now } = input
  const scopedBots = botId ? bots.filter((b) => b.botId === botId) : bots
  const cutoff = range === 'all' ? 0 : now - RANGE_MS[range]

  const fleetAcc = createTotalsAcc()
  const fleetDaily = new Map<string, TotalsAcc>()
  const fleetModels = new Map<
    string,
    { model: string; provider: BotUsageProviderId; acc: TotalsAcc }
  >()
  const providersSet = new Set<BotUsageProviderId>()

  type BotAccBucket = {
    bot: BotAttributionTarget
    acc: TotalsAcc
    bySource: Map<BotUsageSourceKind, TotalsAcc>
    byModel: Map<string, { model: string; provider: BotUsageProviderId; acc: TotalsAcc }>
    daily: Map<string, TotalsAcc>
    sessions: BotUsageSessionItem[]
  }

  const botBuckets = new Map<string, BotAccBucket>(
    scopedBots.map((bot) => [
      bot.botId,
      {
        bot,
        acc: createTotalsAcc(),
        bySource: new Map(),
        byModel: new Map(),
        daily: new Map(),
        sessions: []
      }
    ])
  )

  for (const session of sessions) {
    if (session.totalTokens <= 0) {
      continue
    }
    if (cutoff > 0 && session.lastActiveMs < cutoff) {
      continue
    }
    const match = attributeSession(session, scopedBots)
    if (!match) {
      continue
    }
    const bucket = botBuckets.get(match.bot.botId)
    if (!bucket) {
      continue
    }

    providersSet.add(session.provider)
    addSessionToAcc(fleetAcc, session)
    addSessionToAcc(bucket.acc, session)
    addDaily(fleetDaily, session)
    addDaily(bucket.daily, session)

    let sAcc = bucket.bySource.get(match.source)
    if (!sAcc) {
      sAcc = createTotalsAcc()
      bucket.bySource.set(match.source, sAcc)
    }
    addSessionToAcc(sAcc, session)

    addModel(fleetModels, session)
    addModel(bucket.byModel, session)

    bucket.sessions.push({
      sessionId: session.sessionId,
      title: match.title,
      source: match.source,
      provider: session.provider,
      model: session.model,
      lastActiveAt: session.lastActiveAt,
      totalTokens: session.totalTokens,
      newInputTokens: session.newInputTokens,
      outputTokens: session.outputTokens,
      cacheReadTokens: session.cacheReadTokens,
      cacheWriteTokens: session.cacheWriteTokens,
      cacheHitRate: computeCacheHitRate(session.newInputTokens, session.cacheReadTokens),
      estimatedCostUsd: session.estimatedCostUsd,
      turns: session.turns
    })
  }

  const toModelRows = (
    map: Map<string, { model: string; provider: BotUsageProviderId; acc: TotalsAcc }>
  ): BotUsageModelBreakdown[] =>
    [...map.values()]
      .map((entry) => ({
        model: entry.model,
        provider: entry.provider,
        ...finalizeTotals(entry.acc)
      }))
      .sort((a, b) => b.totalTokens - a.totalTokens)

  const byBot: BotUsageBotEntry[] = [...botBuckets.values()]
    .map((bucket) => ({
      botId: bucket.bot.botId,
      botName: bucket.bot.botName,
      agent: bucket.bot.agent,
      summary: finalizeTotals(bucket.acc),
      bySource: ([...bucket.bySource.entries()] as [BotUsageSourceKind, TotalsAcc][])
        .map(([source, acc]): BotUsageSourceBreakdown => ({ source, ...finalizeTotals(acc) }))
        .sort((a, b) => b.totalTokens - a.totalTokens),
      byModel: toModelRows(bucket.byModel),
      topSessions: bucket.sessions
        .sort((a, b) => b.totalTokens - a.totalTokens)
        .slice(0, TOP_SESSIONS_LIMIT),
      daily: buildDailyPoints(bucket.daily)
    }))
    .sort(
      (a, b) => b.summary.totalTokens - a.summary.totalTokens || a.botName.localeCompare(b.botName)
    )

  const daily = buildDailyPoints(fleetDaily)

  return {
    range,
    generatedAt: now,
    summary: {
      ...finalizeTotals(fleetAcc),
      activeDays: daily.filter((point) => point.totalTokens > 0).length
    },
    daily,
    byBot,
    byModel: toModelRows(fleetModels),
    providersWithData: [...providersSet]
  }
}
