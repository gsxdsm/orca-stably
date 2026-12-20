import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useShellStorage } from '../platform/shell-storage/shell-storage'
import { persistMirrored } from '../storage/mirrored-storage-keys'

// Per device: show every bot across all machines without capping, folding, or hiding quiet/paused bots.
export const ALWAYS_SHOW_ALL_BOTS_KEY = 'orca:alwaysShowAllBots'

export const DEFAULT_ALWAYS_SHOW_ALL_BOTS = true

export function parseAlwaysShowAllBots(raw: string | null | undefined): boolean {
  return raw === 'false' ? false : DEFAULT_ALWAYS_SHOW_ALL_BOTS
}

let enabled = DEFAULT_ALWAYS_SHOW_ALL_BOTS
let revision = 0
let writeChain: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function publish(next: boolean): void {
  if (next === enabled) {
    return
  }
  enabled = next
  for (const listener of listeners) {
    listener()
  }
}

export async function reloadAlwaysShowAllBots(): Promise<void> {
  const loadRevision = revision
  await writeChain
  let raw: string | null
  try {
    raw = await AsyncStorage.getItem(ALWAYS_SHOW_ALL_BOTS_KEY)
  } catch {
    return
  }
  // A choice made while reading is newer than what storage held.
  if (revision === loadRevision) {
    publish(parseAlwaysShowAllBots(raw))
  }
}

// Read once at load so the first Home or Host screen already uses the saved choice.
void reloadAlwaysShowAllBots()

export function getAlwaysShowAllBots(): boolean {
  return enabled
}

export function setAlwaysShowAllBots(next: boolean): void {
  revision += 1
  publish(next)
  writeChain = writeChain
    .then(() => persistMirrored(ALWAYS_SHOW_ALL_BOTS_KEY, String(next)))
    .catch((error: unknown) => console.warn('Always show all bots could not be saved', error))
}

// Re-read when the first reader mounts, so a screen opened after Settings shows the saved choice.
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    void reloadAlwaysShowAllBots()
  }
  return () => {
    listeners.delete(listener)
  }
}

const read = (): boolean => enabled

/** Whether this device shows every bot without capping or folding. On by default. */
export function useAlwaysShowAllBots(): boolean {
  const shellStorage = useShellStorage()
  const saved = useSyncExternalStore(subscribe, read, read)
  return shellStorage === null
    ? saved
    : parseAlwaysShowAllBots(shellStorage[ALWAYS_SHOW_ALL_BOTS_KEY])
}
