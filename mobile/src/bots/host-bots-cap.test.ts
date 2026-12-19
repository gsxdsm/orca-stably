import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BOT_SIDEBAR_VIEW,
  type BotSidebarSortBy
} from '../../../src/shared/bots/bot-sidebar-view'
import { LOCAL_EXECUTION_HOST_ID } from '../../../src/shared/execution-host/execution-host'
import type { WorkspaceLineage } from '../../../src/shared/worktree/lineage-types'
import type { WorkspaceKey } from '../../../src/shared/workspace/identity/workspace-scope'
import type { Translate } from '../i18n/mobile-i18n'
import type { Worktree } from '../worktree/workspace-list/workspace-list-types'
import {
  buildHostBotSections,
  type HostBotListing,
  type HostBotSectionInputs
} from './host-bot-sections'
import { hostBotFoldKey } from './host-bot-fold-key'
import { drawnHostBotSections } from './host-bots-cap'

const t: Translate = (_key, fallback) => fallback

function row(id: string, extra: Partial<Worktree> = {}): Worktree {
  const drawn: Worktree = {
    worktreeId: id,
    repoId: 'repo',
    repo: 'repo',
    branch: id,
    displayName: id,
    path: `/r/${id}`,
    liveTerminalCount: 0,
    hasAttachedPty: false,
    unread: false,
    isPinned: false,
    linkedPR: null,
    ...extra
  }
  return drawn
}

function lineage(child: string, parent: WorkspaceKey): WorkspaceLineage {
  return {
    childWorkspaceKey: `worktree:${child}`,
    parentWorkspaceKey: parent,
    origin: 'cli',
    capture: { source: 'explicit-cli-flag', confidence: 'explicit' },
    createdAt: 1
  }
}

/** `count` bots in manual order; `working` bots' homes report a working agent. */
function build(
  opts: {
    count: number
    working?: number[]
    search?: string
    /** A worker workspace, working, under this bot (by index), listed only under it. */
    workingWorkerOf?: number
  },
  overrides?: Partial<HostBotSectionInputs>
) {
  const bots = Array.from({ length: opts.count }, (_, i) => ({
    id: `bot-${i}`,
    name: `Bot ${i}`,
    folderWorkspaceId: `home-${i}`,
    avatar: null,
    paused: false,
    chatSessionId: null
  }))
  const homes = bots.map((bot, i) =>
    row(`folder:${bot.folderWorkspaceId}`, {
      displayName: bot.name,
      workspaceKind: 'folder-workspace',
      botHome: true,
      ...(opts.working?.includes(i) ? { status: 'working' as const } : {})
    })
  )
  // An idle worker whose own child lane is working: Hide bot workspaces lists both under the bot alone.
  const worker =
    opts.workingWorkerOf === undefined
      ? []
      : [row('worker'), row('lane', { parentWorktreeId: 'worker', status: 'working' })]
  const workspaceLineage: Record<string, WorkspaceLineage> =
    opts.workingWorkerOf === undefined
      ? {}
      : { 'worktree:worker': lineage('worker', `folder:home-${opts.workingWorkerOf}`) }
  const listing: HostBotListing = {
    kind: 'listed',
    hostId: LOCAL_EXECUTION_HOST_ID,
    hostLabel: 'Mac',
    bots,
    hideBotCreated: true,
    view: DEFAULT_BOT_SIDEBAR_VIEW,
    workspaceLineage,
    worktreeLineage: {}
  }
  return buildHostBotSections({
    rows: [...homes, ...worker],
    listings: [listing],
    collapsedGroups: new Set(),
    repoHostIdByRepoId: new Map(),
    search: opts.search ?? '',
    drawRow: (r) => ({ row: r, view: {} }),
    pairedHostId: 'paired',
    chatTrees: new Map(),
    chatFolds: {},
    chatSteps: {},
    t,
    ...overrides
  })
}

function drawnNames(result: ReturnType<typeof build>, capBots = true): string[] {
  return drawnHostBotSections(result, capBots, false)[0].data.map(({ row, view }) =>
    view.botsShowMore ? `more:${view.botsShowMore.hidden}` : row.displayName
  )
}

describe('the phone Bots cap', () => {
  it('lists three bots or fewer whole', () => {
    expect(build({ count: 3 }).capped).toBeUndefined()
    expect(drawnNames(build({ count: 3 }))).toEqual(['Bot 0', 'Bot 1', 'Bot 2'])
  })

  it('caps 30 idle bots at three and counts the rest', () => {
    expect(drawnNames(build({ count: 30 }))).toEqual(['Bot 0', 'Bot 1', 'Bot 2', 'more:27'])
  })

  it('never hides a working bot past the first three, in its place', () => {
    expect(drawnNames(build({ count: 30, working: [3, 20] }))).toEqual([
      'Bot 0',
      'Bot 1',
      'Bot 2',
      'Bot 3',
      'Bot 20',
      'more:25'
    ])
  })

  it('keeps a bot whose nested workspace is working, with that workspace under it', () => {
    const result = build({ count: 12, workingWorkerOf: 7 })
    expect(drawnNames(result)).toEqual([
      'Bot 0',
      'Bot 1',
      'Bot 2',
      'Bot 7',
      'worker',
      'lane',
      'more:8'
    ])
  })

  it('shows every search match', () => {
    const result = build({ count: 30, search: 'Bot 1' })
    expect(result.capped).toBeUndefined()
    expect(drawnNames(result)).toHaveLength(11)
  })

  it('lists every bot in a sidebar or wide layout', () => {
    expect(drawnNames(build({ count: 30 }), false)).toHaveLength(30)
  })
})

describe('the phone Bots sort', () => {
  const bots = [
    { id: 'atlas', name: 'Atlas', sidebarOrder: 2, createdAt: 100 },
    { id: 'zulu', name: 'Zulu', sidebarOrder: 1, createdAt: 300 },
    { id: 'birch', name: 'Birch', sidebarOrder: 0, createdAt: 100 },
    { id: 'cedar', name: 'Cedar', sidebarOrder: 3, createdAt: 100 },
    { id: 'elm', name: 'Elm', sidebarOrder: 4, createdAt: 100 }
  ].map((bot) => ({
    ...bot,
    folderWorkspaceId: bot.id,
    avatar: null,
    paused: false,
    chatSessionId: null
  }))
  const homes = bots.map((bot) =>
    row(`folder:${bot.id}`, {
      displayName: bot.name,
      workspaceKind: 'folder-workspace',
      botHome: true,
      lastActivityAt: bot.id === 'atlas' ? 200 : 0,
      ...(bot.id === 'cedar' ? { status: 'working' as const } : {})
    })
  )
  const worker = row('worker', { lastActivityAt: 400 })
  const birchWorker = row('birch-worker')
  const expected: [BotSidebarSortBy, string[]][] = [
    ['manual', ['Birch', 'birch-worker', 'Zulu', 'Atlas', 'worker', 'Cedar', 'Elm']],
    ['name', ['Atlas', 'worker', 'Birch', 'birch-worker', 'Cedar', 'Elm', 'Zulu']],
    ['recent', ['Elm', 'Atlas', 'worker', 'Zulu', 'Birch', 'birch-worker', 'Cedar']],
    ['smart', ['Birch', 'birch-worker', 'Cedar', 'Elm', 'Atlas', 'worker', 'Zulu']]
  ]

  const listing = {
    kind: 'listed',
    hostId: LOCAL_EXECUTION_HOST_ID,
    hostLabel: 'Mac',
    bots,
    hideBotCreated: true,
    view: { ...DEFAULT_BOT_SIDEBAR_VIEW, sortBy: 'name' },
    needsYou: { birch: 1 },
    lastChatActivityAt: { elm: 600, birch: 150 },
    workspaceLineage: {
      'worktree:worker': lineage('worker', 'folder:atlas'),
      'worktree:birch-worker': lineage('birch-worker', 'folder:birch')
    },
    worktreeLineage: {}
  } as const satisfies HostBotListing
  const inputs = { rows: [...homes, worker, birchWorker], listings: [listing] }

  it.each(expected)('keeps each bot and its workers together in %s order', (sortBy, order) => {
    const result = build({ count: 0 }, { ...inputs, sortBy })
    expect(drawnNames(result, false)).toEqual(order)
  })

  it('keeps folded bots in the same order and keeps newer rows ahead of a visible working bot', () => {
    const result = build(
      { count: 0 },
      {
        ...inputs,
        sortBy: 'recent',
        listings: [{ ...listing, needsYou: {} }],
        collapsedGroups: new Set(bots.map(({ id }) => hostBotFoldKey(LOCAL_EXECUTION_HOST_ID, id)))
      }
    )
    expect(drawnNames(result)).toEqual(['Elm', 'Atlas', 'Zulu', 'Birch', 'Cedar'])
  })
})
