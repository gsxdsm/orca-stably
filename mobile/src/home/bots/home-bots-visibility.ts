import type { HomeBotRow } from './home-bot-rows'

// As many as Active shows; the Bots tab has the rest.
export const BOT_ROWS_SHOWN = 3

const MAX_EXPANDED_BOT_SLOTS = 6

/** Feed's visible bots: all rows when `alwaysShowAllBots` is on, otherwise capped to `BOT_ROWS_SHOWN`. */
export function visibleHomeBotRows(
  rows: readonly HomeBotRow[],
  alwaysShowAllBots: boolean
): readonly HomeBotRow[] {
  return alwaysShowAllBots ? rows : rows.slice(0, BOT_ROWS_SHOWN)
}

/** Feed skeleton slot budget while bots are loading. */
export function feedBotSlotLimit(
  previewBotsTotal: number | undefined,
  alwaysShowAllBots: boolean
): number {
  if (!alwaysShowAllBots) {
    return BOT_ROWS_SHOWN
  }
  return Math.min(
    Math.max(previewBotsTotal ?? BOT_ROWS_SHOWN, BOT_ROWS_SHOWN),
    MAX_EXPANDED_BOT_SLOTS
  )
}
