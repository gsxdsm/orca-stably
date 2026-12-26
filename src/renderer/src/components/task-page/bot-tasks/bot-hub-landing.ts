import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'orca.botHub.landingDefault'

const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

/** Defaults to true so Desktop & Web open on the Bot & Task Hub when bots are present. */
export function isBotHubLandingEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === '0' || raw === 'false') {
      return false
    }
    return true
  } catch {
    return true
  }
}

export function setBotHubLandingEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  emit()
}

export function subscribeBotHubLanding(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useBotHubLandingEnabled(): boolean {
  return useSyncExternalStore(
    subscribeBotHubLanding,
    isBotHubLandingEnabled,
    isBotHubLandingEnabled
  )
}
