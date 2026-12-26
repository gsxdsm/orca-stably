import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../../shared/bot-types'
import {
  botItemActivityAt,
  isBotItemSnoozed,
  isLiveBotItemWorker,
  isOpenBotItemStatus,
  type BotItem
} from '../../../../../shared/bots/items/bot-items'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { BotTaskEntry } from './bot-tasks-filtering'

export type BotHubRosterEntry = {
  botKey: string
  bot: Bot
  hostLabel: string | null
  offline: boolean
  needsYouCount: number
  workingCount: number
  waitingCount: number
  plannedCount: number
  liveWorkerCount: number
  openCount: number
  latestActivityAt: number
}

export type BotHubQuickReplyOption = {
  label: string
  detail?: string
  recommended: boolean
}

export type BotHubNeedsYouCardModel = {
  entry: BotTaskEntry
  prompt: string | null
  gist: string | null
  options: readonly BotHubQuickReplyOption[]
  multiDecision: boolean
  questionId?: string
}

export function countLiveWorkersOnItem(item: Pick<BotItem, 'links'>): number {
  let total = 0
  for (const link of item.links) {
    if (link.kind === 'dispatch' && isLiveBotItemWorker(link.state)) {
      total += 1
    }
  }
  return total
}

/**
 * Builds a unified globally-sorted multi-machine bots roster (matching unified-sorted-bots-list):
 * Needs you first -> live workers / in-progress -> most recent task activity -> alphabetical.
 */
export function buildBotHubRoster(args: {
  bots: readonly Bot[]
  entries: readonly BotTaskEntry[]
  hostLabels: ReadonlyMap<ExecutionHostId, string>
  offlineHostIds: ReadonlySet<ExecutionHostId>
  now: number
}): BotHubRosterEntry[] {
  const { bots, entries, hostLabels, offlineHostIds, now } = args
  const byBotKey = new Map<string, BotHubRosterEntry>()

  for (const bot of bots) {
    const botKey = botRefKey(bot)
    if (byBotKey.has(botKey)) {
      continue
    }
    byBotKey.set(botKey, {
      botKey,
      bot,
      hostLabel: hostLabels.get(bot.hostId) ?? null,
      offline: offlineHostIds.has(bot.hostId),
      needsYouCount: 0,
      workingCount: 0,
      waitingCount: 0,
      plannedCount: 0,
      liveWorkerCount: 0,
      openCount: 0,
      latestActivityAt: 0
    })
  }

  for (const entry of entries) {
    const row = byBotKey.get(entry.botKey)
    if (!row) {
      continue
    }
    const { item } = entry
    const activityAt = botItemActivityAt(item, now)
    if (activityAt > row.latestActivityAt) {
      row.latestActivityAt = activityAt
    }
    if (!isOpenBotItemStatus(item.status) || isBotItemSnoozed(item, now)) {
      continue
    }
    row.openCount += 1
    row.liveWorkerCount += countLiveWorkersOnItem(item)
    switch (item.status) {
      case 'needs_you':
        row.needsYouCount += 1
        break
      case 'working':
        row.workingCount += 1
        break
      case 'waiting':
        row.waitingCount += 1
        break
      case 'planned':
        row.plannedCount += 1
        break
    }
  }

  return [...byBotKey.values()].toSorted((a, b) => {
    const aNeeds = a.needsYouCount > 0 ? 1 : 0
    const bNeeds = b.needsYouCount > 0 ? 1 : 0
    if (aNeeds !== bNeeds) {
      return bNeeds - aNeeds
    }
    if (a.needsYouCount !== b.needsYouCount) {
      return b.needsYouCount - a.needsYouCount
    }
    const aActive = a.liveWorkerCount > 0 || a.workingCount > 0 ? 1 : 0
    const bActive = b.liveWorkerCount > 0 || b.workingCount > 0 ? 1 : 0
    if (aActive !== bActive) {
      return bActive - aActive
    }
    if (a.liveWorkerCount !== b.liveWorkerCount) {
      return b.liveWorkerCount - a.liveWorkerCount
    }
    if (a.workingCount !== b.workingCount) {
      return b.workingCount - a.workingCount
    }
    if (a.latestActivityAt !== b.latestActivityAt) {
      return b.latestActivityAt - a.latestActivityAt
    }
    return a.bot.name.localeCompare(b.bot.name)
  })
}

/** Extracts inline actionable Needs-you decision cards across all connected machines. */
export function buildNeedsYouDecisionCards(
  entries: readonly BotTaskEntry[],
  now: number
): BotHubNeedsYouCardModel[] {
  const needs = entries
    .filter((entry) => entry.item.status === 'needs_you' && !isBotItemSnoozed(entry.item, now))
    .toSorted((a, b) => botItemActivityAt(b.item, now) - botItemActivityAt(a.item, now))

  return needs.map((entry) => {
    const question = entry.item.question
    const decisions = question?.decisions ?? []
    const singleDecision = decisions.length === 1 && !decisions[0]?.multi ? decisions[0] : null
    const options: BotHubQuickReplyOption[] = singleDecision
      ? singleDecision.replies.map((reply) => ({
          label: reply.label,
          detail: reply.detail,
          recommended: reply.recommended
        }))
      : []
    const prompt = singleDecision?.question ?? decisions[0]?.question ?? null
    const gist = question?.gist ?? (question?.text?.trim() || null)
    return {
      entry,
      prompt,
      gist,
      options,
      multiDecision: decisions.length > 1 || Boolean(decisions[0]?.multi),
      questionId: question?.eventId
    }
  })
}
