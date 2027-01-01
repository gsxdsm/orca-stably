import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'

export type BotMetricsRange = '24h' | '7d' | '30d' | 'all'

export const BOT_METRICS_RANGES: readonly BotMetricsRange[] = ['24h', '7d', '30d', 'all']

export const DAY_MS = 24 * 60 * 60 * 1000

export const RANGE_MS: Record<Exclude<BotMetricsRange, 'all'>, number> = {
  '24h': DAY_MS,
  '7d': 7 * DAY_MS,
  '30d': 30 * DAY_MS
}

export type BotMetricsWorkersSummary = {
  total: number
  active: number
  completed: number
  failed: number
  stopped: number
  /** completed / (completed + failed), or null when no settled workers exist. */
  successRate: number | null
  totalDurationMs: number
  avgDurationMs: number | null
}

export type BotMetricsPrSummary = {
  total: number
  open: number
  merged: number
  closed: number
}

export type BotMetricsSummary = {
  totalItems: number
  openItems: number
  workingItems: number
  needsYouItems: number
  waitingItems: number
  plannedItems: number
  doneItems: number
  canceledItems: number
  /** done / (done + canceled), or null when no closed items exist in the range. */
  completionRate: number | null
  workers: BotMetricsWorkersSummary
  prs: BotMetricsPrSummary
  activeDays: number
  activeBots: number
  totalBots: number
}

export type BotMetricsDailyPoint = {
  dateKey: string
  dayStartMs: number
  items: number
  completed: number
  workers: number
  intensity: 0 | 1 | 2 | 3 | 4
}

export type BotMetricsBotRow = {
  target: MobileBotTarget
  summary: BotMetricsSummary
  shareOfItems: number
  lastActivityAt: number | null
}

export type BotMetricsAgentRow = {
  agent: string
  workers: number
  active: number
  completed: number
  failed: number
  stopped: number
  successRate: number | null
  totalDurationMs: number
  avgDurationMs: number | null
  share: number
}

export type BotMetricsHostRow = {
  hostKey: string
  hostName: string
  online: boolean
  botCount: number
  openItems: number
  doneItems: number
  needsYouItems: number
  activeWorkers: number
  totalWorkers: number
}

export type BotMetricsSnapshot = {
  range: BotMetricsRange
  summary: BotMetricsSummary
  dailySeries: BotMetricsDailyPoint[]
  bestDay: BotMetricsDailyPoint | null
  byBot: BotMetricsBotRow[]
  byAgent: BotMetricsAgentRow[]
  byHost: BotMetricsHostRow[]
  hasAnyData: boolean
  hasAnyEntriesOutsideRange: boolean
}

export function localDateKey(ms: number): string {
  const date = new Date(ms)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function startOfLocalDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

export function formatMetricsDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) {
    return '—'
  }
  const totalSeconds = Math.floor(ms / 1000)
  if (totalSeconds < 60) {
    return `${totalSeconds}s`
  }
  const totalMinutes = Math.floor(totalSeconds / 60)
  const totalHours = Math.floor(totalMinutes / 60)
  const totalDays = Math.floor(totalHours / 24)
  if (totalDays > 0) {
    const remHours = totalHours % 24
    return remHours > 0 ? `${totalDays}d ${remHours}h` : `${totalDays}d`
  }
  if (totalHours > 0) {
    const remMinutes = totalMinutes % 60
    return remMinutes > 0 ? `${totalHours}h ${remMinutes}m` : `${totalHours}h`
  }
  return `${totalMinutes}m`
}

export function formatMetricsPercent(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) {
    return '—'
  }
  return `${Math.round(ratio * 100)}%`
}
