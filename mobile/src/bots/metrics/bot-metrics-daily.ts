import { botItemLinksOnePerChain, type BotItem } from '../../../../src/shared/bots/items/bot-items'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import {
  DAY_MS,
  localDateKey,
  startOfLocalDay,
  type BotMetricsDailyPoint,
  type BotMetricsRange
} from './bot-metrics-types'

export function itemReferenceTimestamp(item: BotItem): number {
  return Math.max(
    item.lastActivityAt || 0,
    item.updatedAt || 0,
    item.closedAt || 0,
    item.createdAt || 0
  )
}

function intensityForCount(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) {
    return 0
  }
  const ratio = count / max
  if (ratio >= 0.75) {
    return 4
  }
  if (ratio >= 0.5) {
    return 3
  }
  if (ratio >= 0.25) {
    return 2
  }
  return 1
}

export function buildDailySeries(
  entries: readonly BotTaskRowEntry[],
  range: BotMetricsRange,
  now: number
): { series: BotMetricsDailyPoint[]; bestDay: BotMetricsDailyPoint | null } {
  const dayCount = range === '24h' ? 7 : range === '7d' ? 7 : 14
  const todayStart = startOfLocalDay(now)
  const buckets = new Map<
    string,
    { dateKey: string; dayStartMs: number; items: number; completed: number; workers: number }
  >()
  const orderedKeys: string[] = []

  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const dayStartMs = todayStart - offset * DAY_MS
    const dateKey = localDateKey(dayStartMs)
    orderedKeys.push(dateKey)
    buckets.set(dateKey, { dateKey, dayStartMs, items: 0, completed: 0, workers: 0 })
  }

  for (const entry of entries) {
    const { item } = entry
    const refTs = itemReferenceTimestamp(item)
    if (refTs > 0) {
      const bucket = buckets.get(localDateKey(refTs))
      if (bucket) {
        bucket.items += 1
      }
    }
    if (item.status === 'done') {
      const closedTs = item.closedAt ?? item.updatedAt ?? item.lastActivityAt
      if (closedTs > 0) {
        const bucket = buckets.get(localDateKey(closedTs))
        if (bucket) {
          bucket.completed += 1
        }
      }
    }
    for (const link of botItemLinksOnePerChain(item.links)) {
      if (link.kind !== 'dispatch') {
        continue
      }
      const workerTs = link.settledAt ?? link.startedAt ?? refTs
      if (workerTs > 0) {
        const bucket = buckets.get(localDateKey(workerTs))
        if (bucket) {
          bucket.workers += 1
        }
      }
    }
  }

  let maxScore = 0
  for (const bucket of buckets.values()) {
    const score = bucket.items + bucket.workers
    if (score > maxScore) {
      maxScore = score
    }
  }

  const series: BotMetricsDailyPoint[] = orderedKeys.map((key) => {
    const bucket = buckets.get(key)!
    const score = bucket.items + bucket.workers
    return {
      dateKey: bucket.dateKey,
      dayStartMs: bucket.dayStartMs,
      items: bucket.items,
      completed: bucket.completed,
      workers: bucket.workers,
      intensity: intensityForCount(score, maxScore)
    }
  })

  let bestDay: BotMetricsDailyPoint | null = null
  for (const point of series) {
    const score = point.items + point.workers
    if (score > 0 && (!bestDay || score > bestDay.items + bestDay.workers)) {
      bestDay = point
    }
  }

  return { series, bestDay }
}
