import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_BOT_SIDEBAR_VIEW } from '../../../src/shared/bots/sidebar/bot-sidebar-view'
import { LOCAL_EXECUTION_HOST_ID } from '../../../src/shared/execution-host/execution-host'
import { BOTS_GROUP_KEY } from '../../../src/shared/sidebar-list/sections/group-keys'
import type { Translate } from '../i18n/mobile-i18n'
import {
  isPageStorageKey,
  NEGOTIATED_PAGE_STORAGE_KEYS,
  PAGE_STORAGE_EXACT_KEYS,
  TERMINAL_SETTINGS_STORAGE_KEYS
} from '../mobile-web-shell/page-storage/page-storage-keys'
import type { HomeBotRow } from '../home/bots/home-bot-rows'
import { BOT_ROWS_SHOWN, visibleHomeBotRows } from '../home/bots/home-bots-visibility'
import type { Worktree } from '../worktree/workspace-list/workspace-list-types'
import {
  ALWAYS_SHOW_ALL_BOTS_KEY,
  DEFAULT_ALWAYS_SHOW_ALL_BOTS,
  getAlwaysShowAllBots,
  parseAlwaysShowAllBots,
  reloadAlwaysShowAllBots,
  setAlwaysShowAllBots
} from './always-show-all-bots-preference'
import { buildHostBotSections, type HostBotListing } from './host-bot-sections'
import { drawnHostBotSections } from './host-bots-cap'
import { phoneBotSchema } from './core/host-bots-operations'

const storage = new Map<string, string>()

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => storage.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      storage.set(key, value)
    }),
    removeItem: vi.fn(async (key: string) => {
      storage.delete(key)
    }),
    multiGet: vi.fn(async (keys: readonly string[]) =>
      keys.map((key) => [key, storage.get(key) ?? null] as const)
    )
  }
}))

const t: Translate = (_key, fallback) => fallback

function makeHomeBotRow(index: number, hostLabel = 'Mac Studio'): HomeBotRow {
  return {
    kind: 'bot',
    key: `place-${index}\nbot:bot-${index}`,
    placeKey: `place-${index}`,
    computerKey: `host-${index}`,
    pairedHostId: `host-${index}`,
    executionHost: LOCAL_EXECUTION_HOST_ID,
    hostLabel,
    title: `Bot ${index}`,
    preview: '',
    age: null,
    unread: false,
    needsYou: 0,
    activityAt: 1_000 - index,
    bot: phoneBotSchema.parse({
      id: `bot-${index}`,
      name: `Bot ${index}`,
      folder: `bot-${index}`,
      folderWorkspaceId: `home-${index}`,
      avatar: null,
      paused: false,
      agent: 'claude',
      notifications: { needsPermission: false, taskComplete: false, couldNotFinish: false },
      members: [],
      slack: null,
      linear: null,
      github: null,
      google: false,
      chatSessionId: null
    }),
    dot: null,
    line: null,
    asking: false
  }
}

function makeWorktree(id: string, displayName: string, extra: Partial<Worktree> = {}): Worktree {
  return {
    worktreeId: id,
    repoId: 'repo',
    repo: 'repo',
    branch: id,
    displayName,
    path: `/r/${id}`,
    liveTerminalCount: 0,
    hasAttachedPty: false,
    unread: false,
    isPinned: false,
    linkedPR: null,
    ...extra
  }
}

describe('alwaysShowAllBots preference', () => {
  beforeEach(async () => {
    storage.clear()
    setAlwaysShowAllBots(DEFAULT_ALWAYS_SHOW_ALL_BOTS)
    storage.clear()
    await reloadAlwaysShowAllBots()
  })

  it('defaults to true when unset and persists false/true round-trips in AsyncStorage', async () => {
    expect(DEFAULT_ALWAYS_SHOW_ALL_BOTS).toBe(true)
    expect(getAlwaysShowAllBots()).toBe(true)
    expect(parseAlwaysShowAllBots(null)).toBe(true)
    expect(parseAlwaysShowAllBots(undefined)).toBe(true)
    expect(parseAlwaysShowAllBots('true')).toBe(true)
    expect(parseAlwaysShowAllBots('false')).toBe(false)

    setAlwaysShowAllBots(false)
    expect(getAlwaysShowAllBots()).toBe(false)
    await reloadAlwaysShowAllBots()
    expect(storage.get(ALWAYS_SHOW_ALL_BOTS_KEY)).toBe('false')
    expect(getAlwaysShowAllBots()).toBe(false)

    setAlwaysShowAllBots(true)
    expect(getAlwaysShowAllBots()).toBe(true)
    await reloadAlwaysShowAllBots()
    expect(storage.get(ALWAYS_SHOW_ALL_BOTS_KEY)).toBe('true')
    expect(getAlwaysShowAllBots()).toBe(true)
  })

  it('hydrates false from AsyncStorage on reload and defaults back to true when cleared', async () => {
    storage.set(ALWAYS_SHOW_ALL_BOTS_KEY, 'false')
    await reloadAlwaysShowAllBots()
    expect(getAlwaysShowAllBots()).toBe(false)

    storage.delete(ALWAYS_SHOW_ALL_BOTS_KEY)
    await reloadAlwaysShowAllBots()
    expect(getAlwaysShowAllBots()).toBe(true)
  })

  it('is allowlisted for mobile-web-shell page storage synchronization', () => {
    expect(isPageStorageKey(ALWAYS_SHOW_ALL_BOTS_KEY)).toBe(true)
    expect(PAGE_STORAGE_EXACT_KEYS).toContain(ALWAYS_SHOW_ALL_BOTS_KEY)
    expect(TERMINAL_SETTINGS_STORAGE_KEYS).toContain(ALWAYS_SHOW_ALL_BOTS_KEY)
    expect(NEGOTIATED_PAGE_STORAGE_KEYS).toContain(ALWAYS_SHOW_ALL_BOTS_KEY)
  })
})

describe('alwaysShowAllBots list behavior (default ON vs explicit OFF)', () => {
  it('Feed Bots section shows the full uncollapsed bot list by default and caps to BOT_ROWS_SHOWN only when OFF', () => {
    const rows = Array.from({ length: 6 }, (_, i) => makeHomeBotRow(i, i % 2 === 0 ? 'Mac' : 'HA'))

    const defaultRows = visibleHomeBotRows(rows, DEFAULT_ALWAYS_SHOW_ALL_BOTS)
    expect(defaultRows).toHaveLength(6)
    expect(defaultRows.map((row) => row.title)).toEqual([
      'Bot 0',
      'Bot 1',
      'Bot 2',
      'Bot 3',
      'Bot 4',
      'Bot 5'
    ])

    const offRows = visibleHomeBotRows(rows, false)
    expect(offRows).toHaveLength(BOT_ROWS_SHOWN)
    expect(offRows.map((row) => row.title)).toEqual(['Bot 0', 'Bot 1', 'Bot 2'])
  })

  it('Host Bots section caps idle bots and folds paused bots when OFF, and shows every bot when ON', () => {
    const bots = Array.from({ length: 6 }, (_, i) => ({
      id: `bot-${i}`,
      name: `Bot ${i}`,
      folderWorkspaceId: `home-${i}`,
      avatar: null,
      paused: i === 5,
      chatSessionId: null
    }))
    const homes: Worktree[] = bots.map((bot) =>
      makeWorktree(`folder:${bot.folderWorkspaceId}`, bot.name, {
        workspaceKind: 'folder-workspace',
        botHome: true
      })
    )

    const baseListing: HostBotListing = {
      kind: 'listed',
      hostId: LOCAL_EXECUTION_HOST_ID,
      hostLabel: 'Mac',
      bots,
      hideBotCreated: true,
      view: { ...DEFAULT_BOT_SIDEBAR_VIEW, hidePausedBots: true },
      workspaceLineage: {},
      worktreeLineage: {}
    }

    // OFF: hidePausedBots hides Bot 5, capBots caps 5 active bots to 3 + Show 2 more.
    const offBuilt = buildHostBotSections({
      rows: homes,
      listings: [baseListing],
      collapsedGroups: new Set(),
      repoHostIdByRepoId: new Map(),
      search: '',
      pausedOpen: false,
      drawRow: (r) => ({ row: r, view: {} }),
      pairedHostId: 'paired',
      chatTrees: new Map(),
      chatFolds: {},
      chatSteps: {},
      t
    })
    const offDrawn = drawnHostBotSections(offBuilt, true, false)[0].data.map(({ row, view }) =>
      view.botsShowMore ? `more:${view.botsShowMore.hidden}` : row.displayName
    )
    expect(offDrawn).toEqual(['Bot 0', 'Bot 1', 'Bot 2', 'more:2'])

    // ON: lifts hidePausedBots, expands pausedOpen, removes BOTS_GROUP_KEY fold, bypasses cap.
    const onListing: HostBotListing = {
      ...baseListing,
      view: { ...baseListing.view, hidePausedBots: false }
    }
    const onCollapsed = new Set([BOTS_GROUP_KEY])
    onCollapsed.delete(BOTS_GROUP_KEY)
    const onBuilt = buildHostBotSections({
      rows: homes,
      listings: [onListing],
      collapsedGroups: onCollapsed,
      repoHostIdByRepoId: new Map(),
      search: '',
      pausedOpen: true,
      drawRow: (r) => ({ row: r, view: {} }),
      pairedHostId: 'paired',
      chatTrees: new Map(),
      chatFolds: {},
      chatSteps: {},
      t
    })
    const onDrawn = drawnHostBotSections(onBuilt, true, true)[0]
      .data.filter(({ view }) => !view.botsPaused)
      .map(({ row }) => row.displayName)
    expect(onDrawn).toEqual(['Bot 0', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5'])
  })
})
