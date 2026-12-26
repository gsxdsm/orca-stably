import {
  botItemLinksOnePerChain,
  isLiveBotItemWorker
} from '../../../../src/shared/bots/items/bot-items'
import type { MobileBotMachine, MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import {
  addEntryToAcc,
  createSummaryAcc,
  finalizeSummaryAcc,
  type MutableSummaryAcc
} from './bot-metrics-accumulator'
import { buildDailySeries, itemReferenceTimestamp } from './bot-metrics-daily'
import {
  RANGE_MS,
  type BotMetricsAgentRow,
  type BotMetricsBotRow,
  type BotMetricsHostRow,
  type BotMetricsRange,
  type BotMetricsSnapshot
} from './bot-metrics-types'

export {
  BOT_METRICS_RANGES,
  formatMetricsDuration,
  formatMetricsPercent,
  localDateKey,
  type BotMetricsAgentRow,
  type BotMetricsBotRow,
  type BotMetricsDailyPoint,
  type BotMetricsHostRow,
  type BotMetricsPrSummary,
  type BotMetricsRange,
  type BotMetricsSnapshot,
  type BotMetricsSummary,
  type BotMetricsWorkersSummary
} from './bot-metrics-types'

type AgentAcc = {
  workers: number
  active: number
  completed: number
  failed: number
  stopped: number
  totalDurationMs: number
  durationCount: number
}

export function computeBotMetrics(input: {
  targets: readonly MobileBotTarget[]
  machines: readonly MobileBotMachine[]
  entries: readonly BotTaskRowEntry[]
  range: BotMetricsRange
  hostKey?: string | null
  botKey?: string | null
  now: number
}): BotMetricsSnapshot {
  const { targets, machines, entries, range, hostKey = null, botKey = null, now } = input
  const scopedTargets = targets.filter(
    (t) => (!hostKey || t.hostKey === hostKey) && (!botKey || t.key === botKey)
  )
  const scopedEntries = entries.filter(
    (e) => (!hostKey || e.target.hostKey === hostKey) && (!botKey || e.target.key === botKey)
  )
  const filtered =
    range === 'all'
      ? scopedEntries
      : scopedEntries.filter((e) => itemReferenceTimestamp(e.item) >= now - RANGE_MS[range])

  const fleetAcc = createSummaryAcc()
  const botAccs = new Map<string, MutableSummaryAcc>(
    scopedTargets.map((t) => [t.key, createSummaryAcc()])
  )
  const botLastTs = new Map<string, number>()
  const agentAccs = new Map<string, AgentAcc>()

  for (const entry of filtered) {
    addEntryToAcc(fleetAcc, entry, now)
    let bAcc = botAccs.get(entry.target.key)
    if (!bAcc) {
      bAcc = createSummaryAcc()
      botAccs.set(entry.target.key, bAcc)
    }
    addEntryToAcc(bAcc, entry, now)

    const refTs = itemReferenceTimestamp(entry.item)
    if (refTs > (botLastTs.get(entry.target.key) ?? 0)) {
      botLastTs.set(entry.target.key, refTs)
    }

    for (const link of botItemLinksOnePerChain(entry.item.links)) {
      if (link.kind !== 'dispatch') {
        continue
      }
      const agent = (link.agent || entry.target.bot.agent || 'unknown').toLowerCase()
      let aAcc = agentAccs.get(agent)
      if (!aAcc) {
        aAcc = {
          workers: 0,
          active: 0,
          completed: 0,
          failed: 0,
          stopped: 0,
          totalDurationMs: 0,
          durationCount: 0
        }
        agentAccs.set(agent, aAcc)
      }
      aAcc.workers += 1
      if (isLiveBotItemWorker(link.state)) {
        aAcc.active += 1
      } else if (link.state === 'completed') {
        aAcc.completed += 1
      } else if (link.state === 'failed') {
        aAcc.failed += 1
      } else if (link.state === 'stopped') {
        aAcc.stopped += 1
      }
      if (link.startedAt !== null && link.startedAt > 0) {
        const end = link.settledAt ?? (isLiveBotItemWorker(link.state) ? now : null)
        if (end !== null && end >= link.startedAt) {
          aAcc.totalDurationMs += end - link.startedAt
          aAcc.durationCount += 1
        }
      }
    }
  }

  const summary = finalizeSummaryAcc(fleetAcc, scopedTargets.length)
  const { series: dailySeries, bestDay } = buildDailySeries(filtered, range, now)

  const byBot: BotMetricsBotRow[] = scopedTargets
    .map((target) => {
      const botSummary = finalizeSummaryAcc(botAccs.get(target.key) ?? createSummaryAcc(), 1)
      return {
        target,
        summary: botSummary,
        shareOfItems: summary.totalItems > 0 ? botSummary.totalItems / summary.totalItems : 0,
        lastActivityAt: botLastTs.get(target.key) ?? null
      }
    })
    .sort(
      (a, b) =>
        b.summary.totalItems - a.summary.totalItems ||
        b.summary.workers.total - a.summary.workers.total ||
        b.target.needsYou - a.target.needsYou ||
        a.target.bot.name.localeCompare(b.target.bot.name)
    )

  const byAgent: BotMetricsAgentRow[] = [...agentAccs.entries()]
    .map(([agent, acc]) => {
      const settled = acc.completed + acc.failed
      return {
        agent,
        workers: acc.workers,
        active: acc.active,
        completed: acc.completed,
        failed: acc.failed,
        stopped: acc.stopped,
        successRate: settled > 0 ? acc.completed / settled : null,
        totalDurationMs: acc.totalDurationMs,
        avgDurationMs:
          acc.durationCount > 0 ? Math.round(acc.totalDurationMs / acc.durationCount) : null,
        share: summary.workers.total > 0 ? acc.workers / summary.workers.total : 0
      }
    })
    .sort((a, b) => b.workers - a.workers || a.agent.localeCompare(b.agent))

  const hostMap = new Map<string, BotMetricsHostRow>()
  for (const m of machines) {
    if (hostKey && m.hostKey !== hostKey) {
      continue
    }
    hostMap.set(m.hostKey, {
      hostKey: m.hostKey,
      hostName: m.hostName,
      online: m.online,
      botCount: m.botCount,
      openItems: 0,
      doneItems: 0,
      needsYouItems: 0,
      activeWorkers: 0,
      totalWorkers: 0
    })
  }
  for (const row of byBot) {
    const h = hostMap.get(row.target.hostKey)
    if (!h) {
      continue
    }
    h.openItems += row.summary.openItems
    h.doneItems += row.summary.doneItems
    h.needsYouItems += row.summary.needsYouItems
    h.activeWorkers += row.summary.workers.active
    h.totalWorkers += row.summary.workers.total
  }

  return {
    range,
    summary,
    dailySeries,
    bestDay,
    byBot,
    byAgent,
    byHost: [...hostMap.values()].sort(
      (a, b) =>
        b.openItems + b.doneItems - (a.openItems + a.doneItems) ||
        a.hostName.localeCompare(b.hostName)
    ),
    hasAnyData: summary.totalItems > 0,
    hasAnyEntriesOutsideRange: summary.totalItems === 0 && scopedEntries.length > 0
  }
}
