import {
  TERMINAL_SETTINGS_STORAGE_KEYS,
  isHostWorkspaceStorageKey,
  isNativePagePreferenceKey,
  isPageStorageKey,
  isPageStorageKeyForRoute,
  pageRefreshKeepsStoredValue,
  PAGE_STORAGE_MAX_VALUE_CHARS
} from '../../page-storage/page-storage-keys'

// Use init-primed native storage, not page localStorage (disabled on Android and session-scoped on iOS).
// Keep reads synchronous behind AsyncStorage’s async API for first-render timing; writes update cache/post without waiting, and later init repairs dropped writes.
/* eslint-disable no-unused-vars -- Why: keep rememberPreference for criss-cross merge with mod/chat-pinch-zoom while getItem inlines it. */
type PageStorageWriter = (key: string, value: string | null) => boolean

type PageStorageRefusal = 'not-allowed' | 'too-large' | 'not-delivered'

const REFUSAL_SENTENCES: Record<PageStorageRefusal, string> = {
  'not-allowed': 'this screen was not given that setting to write',
  'too-large': `a stored value may be at most ${String(PAGE_STORAGE_MAX_VALUE_CHARS)} characters`,
  'not-delivered': 'the app did not take the write'
}

// Reject only too-large writes: the durable journal’s composer catches that to prevent mutations with unpersisted operation ids.
// Unlisted/ungranted preferences drop silently because their callers have no rejection handlers; log the refusal instead.
export class PageStorageRefusedError extends Error {
  readonly refusal: PageStorageRefusal
  readonly key: string

  constructor(key: string, refusal: PageStorageRefusal) {
    super(`Orca could not save ${key}: ${REFUSAL_SENTENCES[refusal]}.`)
    this.name = 'PageStorageRefusedError'
    this.refusal = refusal
    this.key = key
  }
}

const values = new Map<string, string>()
let snapshot: Readonly<Record<string, string>> | null = null
const changeListeners = new Set<() => void>()

function changed(): void {
  snapshot = null
  changeListeners.forEach((listener) => listener())
}

/** What the page holds now, its own writes included. The same object until something changes. */
export function readPageStorage(): Readonly<Record<string, string>> {
  snapshot ??= Object.fromEntries(values)
  return snapshot
}

export function onPageStorage(listener: () => void): () => void {
  changeListeners.add(listener)
  return () => {
    changeListeners.delete(listener)
  }
}
let write: PageStorageWriter = () => false
// Refuse withheld oversized keys as too-large: the page holds no starting value, so any write would overwrite rather than extend the native value.
let oversizeKeys: ReadonlySet<string> = new Set()
let hostId = ''
let routePathname = ''
// Host-area pages read workspace-scoped keys on demand and may write them across this host’s workspaces.
let readWorkspaceKey: ((key: string) => Promise<string | null>) | null = null
// Session pages do not own the host area, so Chat UI is not a workspace key. Ask the shell when init omitted it.
let readNativePreference: ((key: string) => Promise<string | null>) | null = null

export function publishPageStorage(
  entries: Readonly<Record<string, string>>,
  writer: PageStorageWriter,
  forHostId: string,
  forRoutePathname: string,
  forOversizeKeys: readonly string[] = [],
  forWorkspaceKeyReader: ((key: string) => Promise<string | null>) | null = null,
  forNativePreferenceReader: ((key: string) => Promise<string | null>) | null = null
): void {
  values.clear()
  oversizeKeys = new Set(forOversizeKeys)
  for (const [key, value] of Object.entries(entries)) {
    values.set(key, value)
  }
  write = writer
  hostId = forHostId
  routePathname = forRoutePathname
  readWorkspaceKey = forWorkspaceKeyReader
  readNativePreference = forNativePreferenceReader
  changed()
}

/** Apply native terminal settings without replacing page-owned drafts or pending journals. */
export function refreshPageTerminalSettings(
  entries: Readonly<Record<string, string>>,
  oversize: readonly string[]
): void {
  const nextOversize = new Set(oversizeKeys)
  for (const key of TERMINAL_SETTINGS_STORAGE_KEYS) {
    const value = entries[key]
    if (value === undefined) {
      if (!pageRefreshKeepsStoredValue(key)) {
        values.delete(key)
      }
    } else {
      values.set(key, value)
    }
    if (oversize.includes(key)) {
      nextOversize.add(key)
    } else {
      nextOversize.delete(key)
    }
  }
  oversizeKeys = nextOversize
  changed()
}

function rememberPreference(key: string, value: string | null): string | null {
  const held = values.get(key)
  if (held !== undefined) {
    return held
  }
  if (typeof value === 'string') {
    values.set(key, value)
  }
  return value
}

function getItem(key: string): Promise<string | null> {
  if (
    readWorkspaceKey !== null &&
    isPageStorageKey(key) &&
    isHostWorkspaceStorageKey(key, hostId)
  ) {
    return readWorkspaceKey(key)
  }
  const held = values.get(key)
  if (held !== undefined) {
    return Promise.resolve(held)
  }
  // A shell that throws, or never granted the read, leaves the setting at its default.
  if (readNativePreference !== null && isNativePagePreferenceKey(key)) {
    return readNativePreference(key).then(
      (value) => {
        const current = values.get(key)
        if (current !== undefined) {
          return current
        }
        if (typeof value === 'string') {
          values.set(key, value)
        }
        return value
      },
      () => null
    )
  }
  return Promise.resolve(null)
}

// Never keep refused writes locally; an app-invisible cache value would make a pin appear persisted only to this document.
function accept(key: string, value: string | null): PageStorageRefusal | null {
  if (!isPageStorageKeyForRoute(key, hostId, routePathname, readWorkspaceKey !== null)) {
    return 'not-allowed'
  }
  // Use the envelope’s bound so cached values cannot exceed what the shell will write.
  if (value !== null && value.length > PAGE_STORAGE_MAX_VALUE_CHARS) {
    return 'too-large'
  }
  // Withheld oversized app values are unwritable too; without their initial contents a page write is destructive replacement.
  if (oversizeKeys.has(key)) {
    return 'too-large'
  }
  if (!write(key, value)) {
    return 'not-delivered'
  }
  if (value === null) {
    values.delete(key)
  } else {
    values.set(key, value)
  }
  changed()
  return null
}

// Log refused writes but build plain errors first; discarded rejected promises would create unhandled rejections before the caller chooses its outcome.
function refusalError(
  key: string,
  refusal: PageStorageRefusal | null
): PageStorageRefusedError | null {
  if (refusal === null) {
    return null
  }
  if (refusal === 'too-large') {
    return new PageStorageRefusedError(key, refusal)
  }
  console.warn('[page-bridge] storage-write-dropped', { key, refusal })
  return null
}

function settle(key: string, refusal: PageStorageRefusal | null): Promise<void> {
  const error = refusalError(key, refusal)
  return error === null ? Promise.resolve() : Promise.reject(error)
}

// Apply pairs in order and stop at the first refusal: one batch has one result, not a reported failure mixed with later successful writes.
function applyBatch(pairs: readonly (readonly [string, string | null])[]): Promise<void> {
  for (const [key, value] of pairs) {
    const refusal = accept(key, value)
    if (refusal !== null) {
      return settle(key, refusal)
    }
  }
  return Promise.resolve()
}

const pageAsyncStorage = {
  getItem,
  setItem: (key: string, value: string): Promise<void> => settle(key, accept(key, value)),
  removeItem: (key: string): Promise<void> => settle(key, accept(key, null)),
  multiGet: (keys: readonly string[]): Promise<[string, string | null][]> =>
    Promise.all(
      keys.map(async (key): Promise<[string, string | null]> => [key, await getItem(key)])
    ),
  multiSet: (pairs: readonly [string, string][]): Promise<void> => applyBatch(pairs),
  multiRemove: (keys: readonly string[]): Promise<void> =>
    applyBatch(keys.map((key) => [key, null] as const)),
  getAllKeys: (): Promise<string[]> => Promise.resolve([...values.keys()]),
  clear: (): Promise<void> => Promise.resolve()
}

export default pageAsyncStorage
