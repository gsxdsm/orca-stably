import { useSyncExternalStore } from 'react'

const OPEN_STORAGE_KEY = 'orca.botWorkspace.tasksColumnOpen'

const listeners = new Set<() => void>()

function readStoredOpen(): boolean {
  if (typeof window === 'undefined') {
    return true
  }
  try {
    const raw = window.localStorage.getItem(OPEN_STORAGE_KEY)
    return raw !== '0' && raw !== 'false'
  } catch {
    return true
  }
}

let currentOpen: boolean | null = null

function getSnapshot(): boolean {
  if (currentOpen === null) {
    currentOpen = readStoredOpen()
  }
  return currentOpen
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function setBotWorkspaceTasksOpen(open: boolean): void {
  if (getSnapshot() === open) {
    return
  }
  currentOpen = open
  try {
    window.localStorage.setItem(OPEN_STORAGE_KEY, open ? '1' : '0')
  } catch {
    // Ignore storage errors.
  }
  emit()
}

export function toggleBotWorkspaceTasksOpen(): void {
  setBotWorkspaceTasksOpen(!getSnapshot())
}

export function useBotWorkspaceTasksOpen(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => true)
}

export function resetBotWorkspaceTasksOpenForTests(open?: boolean): void {
  currentOpen = open ?? null
  emit()
}
