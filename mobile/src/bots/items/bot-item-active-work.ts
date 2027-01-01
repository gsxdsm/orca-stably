import { isLiveBotItemWorker, type BotItem } from '../../../../src/shared/bots/items/bot-items'
import type { Translate } from '../../i18n/mobile-i18n'

export type ActiveBotItemWorkSummary = {
  liveWorkers: number
  activeAutomations: number
  total: number
}

/** Counts live workers and active automations currently linked to an item. */
export function countActiveBotItemWork(item: Pick<BotItem, 'links'>): ActiveBotItemWorkSummary {
  let liveWorkers = 0
  let activeAutomations = 0
  for (const link of item.links) {
    if (link.kind === 'dispatch' && isLiveBotItemWorker(link.state)) {
      liveWorkers += 1
    } else if (link.kind === 'automation' && link.active) {
      activeAutomations += 1
    }
  }
  return {
    liveWorkers,
    activeAutomations,
    total: liveWorkers + activeAutomations
  }
}

/** Aggregates active work across one or more items about to be marked done or canceled. */
export function aggregateActiveBotItemWork(
  items: readonly Pick<BotItem, 'links'>[]
): ActiveBotItemWorkSummary {
  let liveWorkers = 0
  let activeAutomations = 0
  for (const item of items) {
    const summary = countActiveBotItemWork(item)
    liveWorkers += summary.liveWorkers
    activeAutomations += summary.activeAutomations
  }
  return {
    liveWorkers,
    activeAutomations,
    total: liveWorkers + activeAutomations
  }
}

/** Formats the confirmation message when closing items that still have live work attached. */
export function formatActiveBotItemWorkMessage(
  to: 'done' | 'canceled',
  work: ActiveBotItemWorkSummary,
  t: Translate
): string {
  const parts: string[] = []
  if (work.liveWorkers > 0) {
    parts.push(
      work.liveWorkers === 1
        ? t('bots.items.closeConfirm.liveWorkerOne', '1 running worker')
        : t('bots.items.closeConfirm.liveWorkerMany', '{{count}} running workers', {
            count: work.liveWorkers
          })
    )
  }
  if (work.activeAutomations > 0) {
    parts.push(
      work.activeAutomations === 1
        ? t('bots.items.closeConfirm.activeAutomationOne', '1 active automation')
        : t('bots.items.closeConfirm.activeAutomationMany', '{{count}} active automations', {
            count: work.activeAutomations
          })
    )
  }
  const activeSummary = parts.join(' and ')
  if (to === 'done') {
    return t(
      'bots.items.closeConfirm.doneBody',
      'This task still has {{active}}. Mark it done anyway?',
      { active: activeSummary }
    )
  }
  return t(
    'bots.items.closeConfirm.cancelBody',
    'This task still has {{active}}. Cancel it anyway?',
    { active: activeSummary }
  )
}
