import {
  botItemLinksOnePerChain,
  isLiveBotItemWorker,
  isOpenBotItemStatus,
  type BotItemLinkView
} from '../../../../src/shared/bots/items/bot-items'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import { itemReferenceTimestamp } from './bot-metrics-daily'
import { localDateKey, type BotMetricsSummary } from './bot-metrics-types'

type PrKind = 'open' | 'merged' | 'closed'

function classifyPrState(
  pr: Extract<BotItemLinkView, { kind: 'pr' | 'dispatch' }>['pr']
): PrKind | null {
  if (!pr) {
    return null
  }
  if (!pr.shown) {
    return 'open'
  }
  if (pr.state === 'merged') {
    return 'merged'
  }
  if (pr.state === 'closed') {
    return 'closed'
  }
  return 'open'
}

export type MutableSummaryAcc = {
  totalItems: number
  openItems: number
  workingItems: number
  needsYouItems: number
  waitingItems: number
  plannedItems: number
  doneItems: number
  canceledItems: number
  workersTotal: number
  workersActive: number
  workersCompleted: number
  workersFailed: number
  workersStopped: number
  workerDurationMs: number
  workerDurationCount: number
  prsByRef: Map<string, PrKind>
  activeDayKeys: Set<string>
  activeBotKeys: Set<string>
}

export function createSummaryAcc(): MutableSummaryAcc {
  return {
    totalItems: 0,
    openItems: 0,
    workingItems: 0,
    needsYouItems: 0,
    waitingItems: 0,
    plannedItems: 0,
    doneItems: 0,
    canceledItems: 0,
    workersTotal: 0,
    workersActive: 0,
    workersCompleted: 0,
    workersFailed: 0,
    workersStopped: 0,
    workerDurationMs: 0,
    workerDurationCount: 0,
    prsByRef: new Map(),
    activeDayKeys: new Set(),
    activeBotKeys: new Set()
  }
}

export function addEntryToAcc(acc: MutableSummaryAcc, entry: BotTaskRowEntry, now: number): void {
  const { item } = entry
  acc.totalItems += 1
  acc.activeBotKeys.add(entry.target.key)

  const refTs = itemReferenceTimestamp(item)
  if (refTs > 0) {
    acc.activeDayKeys.add(localDateKey(refTs))
  }
  if (isOpenBotItemStatus(item.status)) {
    acc.openItems += 1
  }
  switch (item.status) {
    case 'working':
      acc.workingItems += 1
      break
    case 'needs_you':
      acc.needsYouItems += 1
      break
    case 'waiting':
      acc.waitingItems += 1
      break
    case 'planned':
      acc.plannedItems += 1
      break
    case 'done':
      acc.doneItems += 1
      break
    case 'canceled':
      acc.canceledItems += 1
      break
  }

  for (const link of botItemLinksOnePerChain(item.links)) {
    if (link.kind === 'dispatch') {
      acc.workersTotal += 1
      if (isLiveBotItemWorker(link.state)) {
        acc.workersActive += 1
      } else if (link.state === 'completed') {
        acc.workersCompleted += 1
      } else if (link.state === 'failed') {
        acc.workersFailed += 1
      } else if (link.state === 'stopped') {
        acc.workersStopped += 1
      }
      if (link.startedAt !== null && link.startedAt > 0) {
        const end = link.settledAt ?? (isLiveBotItemWorker(link.state) ? now : null)
        if (end !== null && end >= link.startedAt) {
          acc.workerDurationMs += end - link.startedAt
          acc.workerDurationCount += 1
        }
      }
      const prKind = classifyPrState(link.pr)
      if (prKind && link.pr && link.pr.shown) {
        acc.prsByRef.set(link.pr.ref, prKind)
      }
    } else if (link.kind === 'pr') {
      const prKind = classifyPrState(link.pr) ?? 'open'
      const ref = link.pr && link.pr.shown ? link.pr.ref : link.ref
      if (ref) {
        acc.prsByRef.set(ref, prKind)
      }
    }
  }
}

export function finalizeSummaryAcc(acc: MutableSummaryAcc, totalBots: number): BotMetricsSummary {
  const closed = acc.doneItems + acc.canceledItems
  const settled = acc.workersCompleted + acc.workersFailed
  let open = 0
  let merged = 0
  let prsClosed = 0
  for (const kind of acc.prsByRef.values()) {
    if (kind === 'merged') {
      merged += 1
    } else if (kind === 'closed') {
      prsClosed += 1
    } else {
      open += 1
    }
  }
  return {
    totalItems: acc.totalItems,
    openItems: acc.openItems,
    workingItems: acc.workingItems,
    needsYouItems: acc.needsYouItems,
    waitingItems: acc.waitingItems,
    plannedItems: acc.plannedItems,
    doneItems: acc.doneItems,
    canceledItems: acc.canceledItems,
    completionRate: closed > 0 ? acc.doneItems / closed : null,
    workers: {
      total: acc.workersTotal,
      active: acc.workersActive,
      completed: acc.workersCompleted,
      failed: acc.workersFailed,
      stopped: acc.workersStopped,
      successRate: settled > 0 ? acc.workersCompleted / settled : null,
      totalDurationMs: acc.workerDurationMs,
      avgDurationMs:
        acc.workerDurationCount > 0
          ? Math.round(acc.workerDurationMs / acc.workerDurationCount)
          : null
    },
    prs: { total: acc.prsByRef.size, open, merged, closed: prsClosed },
    activeDays: acc.activeDayKeys.size,
    activeBots: acc.activeBotKeys.size,
    totalBots
  }
}
