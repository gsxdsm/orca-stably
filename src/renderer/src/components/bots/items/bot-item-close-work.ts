import { isLiveBotItemWorker, type BotItem } from '../../../../../shared/bots/items/bot-items'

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
