import {
  botItemActivityAt,
  isBotItemSnoozed,
  isLiveBotItemWorker,
  isOpenBotItemStatus,
  type BotItem
} from '../../../../../shared/bots/items/bot-items'

export const BOT_WORKSPACE_TASKS_MIN_WIDTH = 300
export const BOT_WORKSPACE_TASKS_MAX_WIDTH = 560
export const BOT_WORKSPACE_TASKS_DEFAULT_WIDTH = 380

export type BotWorkspaceTasksBuckets = {
  needsYou: BotItem[]
  working: BotItem[]
  waiting: BotItem[]
  planned: BotItem[]
  snoozed: BotItem[]
  closed: BotItem[]
  totalOpen: number
  liveWorkerCount: number
}

export function clampBotWorkspaceColumnWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return BOT_WORKSPACE_TASKS_DEFAULT_WIDTH
  }
  return Math.min(
    BOT_WORKSPACE_TASKS_MAX_WIDTH,
    Math.max(BOT_WORKSPACE_TASKS_MIN_WIDTH, Math.round(width))
  )
}

function matchesItemQuery(item: BotItem, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) {
    return true
  }
  const num = `#${item.number}`
  return (
    item.title.toLowerCase().includes(q) ||
    num.includes(q) ||
    String(item.number) === q ||
    (item.description?.toLowerCase().includes(q) ?? false)
  )
}

function countLiveWorkers(item: BotItem): number {
  let count = 0
  for (const link of item.links) {
    if (link.kind === 'dispatch' && isLiveBotItemWorker(link.state)) {
      count += 1
    }
  }
  return count
}

/**
 * Buckets a single bot's items into Needs you -> In progress -> Waiting -> Planned -> Snoozed -> Closed,
 * each sorted by newest activity first.
 */
export function bucketBotWorkspaceItems(
  items: readonly BotItem[],
  query: string,
  now: number
): BotWorkspaceTasksBuckets {
  const buckets: BotWorkspaceTasksBuckets = {
    needsYou: [],
    working: [],
    waiting: [],
    planned: [],
    snoozed: [],
    closed: [],
    totalOpen: 0,
    liveWorkerCount: 0
  }

  for (const item of items) {
    if (!matchesItemQuery(item, query)) {
      continue
    }
    if (!isOpenBotItemStatus(item.status)) {
      buckets.closed.push(item)
      continue
    }
    if (isBotItemSnoozed(item, now)) {
      buckets.snoozed.push(item)
      continue
    }
    buckets.totalOpen += 1
    buckets.liveWorkerCount += countLiveWorkers(item)
    switch (item.status) {
      case 'needs_you':
        buckets.needsYou.push(item)
        break
      case 'working':
        buckets.working.push(item)
        break
      case 'waiting':
        buckets.waiting.push(item)
        break
      case 'planned':
        buckets.planned.push(item)
        break
    }
  }

  const byNewest = (a: BotItem, b: BotItem): number =>
    botItemActivityAt(b, now) - botItemActivityAt(a, now)

  buckets.needsYou.sort(byNewest)
  buckets.working.sort(byNewest)
  buckets.waiting.sort(byNewest)
  buckets.planned.sort(byNewest)
  buckets.snoozed.sort(byNewest)
  buckets.closed.sort(byNewest)

  return buckets
}
