export const BOT_TASKS_LIST_STORAGE_KEY = 'orca.botTasksHub.listWidth'
export const BOT_TASKS_LIST_MIN_WIDTH = 260
export const BOT_TASKS_LIST_MAX_WIDTH = 680
export const BOT_TASKS_LIST_DEFAULT_WIDTH = 440
export const BOT_TASKS_DETAIL_MIN_WIDTH = 320
export const BOT_TASKS_LIST_KEYBOARD_STEP = 20
export const BOT_TASKS_LIST_KEYBOARD_LARGE_STEP = 50

export function computeBotTasksListMaxWidth(containerWidth?: number | null): number {
  if (containerWidth == null || !Number.isFinite(containerWidth) || containerWidth <= 0) {
    return BOT_TASKS_LIST_MAX_WIDTH
  }
  const availableForList = Math.floor(containerWidth - BOT_TASKS_DETAIL_MIN_WIDTH)
  return Math.max(BOT_TASKS_LIST_MIN_WIDTH, Math.min(BOT_TASKS_LIST_MAX_WIDTH, availableForList))
}

export function clampBotTasksListWidth(width: number, containerWidth?: number | null): number {
  const maxWidth = computeBotTasksListMaxWidth(containerWidth)
  if (!Number.isFinite(width)) {
    return Math.min(BOT_TASKS_LIST_DEFAULT_WIDTH, maxWidth)
  }
  return Math.min(maxWidth, Math.max(BOT_TASKS_LIST_MIN_WIDTH, Math.round(width)))
}

export function parseStoredBotTasksListWidth(raw: string | null): number {
  if (raw == null || raw.trim() === '') {
    return BOT_TASKS_LIST_DEFAULT_WIDTH
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'number' && Number.isFinite(parsed)) {
      return clampBotTasksListWidth(parsed)
    }
    if (typeof parsed === 'string' && parsed.trim() !== '') {
      const coerced = Number(parsed)
      if (Number.isFinite(coerced)) {
        return clampBotTasksListWidth(coerced)
      }
    }
    return BOT_TASKS_LIST_DEFAULT_WIDTH
  } catch {
    return BOT_TASKS_LIST_DEFAULT_WIDTH
  }
}

export function readStoredBotTasksListWidth(): number {
  try {
    return parseStoredBotTasksListWidth(window.localStorage.getItem(BOT_TASKS_LIST_STORAGE_KEY))
  } catch {
    return BOT_TASKS_LIST_DEFAULT_WIDTH
  }
}

export function writeStoredBotTasksListWidth(width: number): void {
  try {
    window.localStorage.setItem(BOT_TASKS_LIST_STORAGE_KEY, String(clampBotTasksListWidth(width)))
  } catch {
    // Ignore storage errors (private mode, quota, disabled storage).
  }
}
