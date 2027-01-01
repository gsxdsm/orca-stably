import { useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '#shared/execution-host/execution-host'
import { BOTS_GROUP_KEY } from '#shared/sidebar-list/sections/group-keys'
import { useAlwaysShowAllBots } from './always-show-all-bots-preference'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import type { WorkspaceSortBy } from '#shared/workspace-view/workspace-view-options'
import type { WorkspaceListItem, Worktree } from '../worktree/workspace-list/workspace-list-types'
import type { MobileLineageStores } from '../worktree/agent-lineage/mobile-workspace-lineage'
import type { LastVisitedWorktreeOnHost } from '../worktree/row-presentation/host-list-highlight'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import {
  buildHostBotSections,
  type HostBotListing,
  type HostBotSections
} from './host-bot-sections'
import { drawBotRow } from './host-bot-row-draw'
import { useBotPurposes } from './create/use-bot-purposes'
import { keptBotRowsFamily, keptBots, useKeepBots } from './hosts/kept-bot-lists'
import { useHostBotChatListInputs } from './chat-tree/use-host-bot-chat-trees'
import { usePublishedBotStatuses } from './use-published-bot-statuses'
import { hostBotFoldKey } from './host-bot-fold-key'
import { HOST_BOTS_PAUSED_OPEN_KEY, useHostBotListOpens } from './host-bot-list-opens-store'
import { hasWorktreeAgentState } from '../worktree/workspace-list/workspace-list-ordering'
import { useSlowPendingKeys } from '../host-screen/workspace-list/use-slow-pending-keys'

const BOTS_LOADING_DELAY_MS = 200
const NO_PENDING_KEYS: ReadonlySet<string> = new Set()

/** The host list's Bots section, drawn from every host's bots, their chats and the list's search. */
export function useHostBotSections(args: {
  client: RpcClient | null
  /** The paired host answers; a search's purpose read waits for it, and reads again after a reconnect. */
  connected: boolean
  hostId: string | undefined
  hostCapabilities: readonly string[]
  listings: readonly HostBotListing[]
  /** A computer has answered on this visit; until then the listings are what the last one kept. */
  listingsLive: boolean
  /** First bot reads or relay discovery are still in flight for this screen. */
  loading?: boolean
  /** Relay discovery completed with no fresh snapshot for this connection. */
  discoveryFailed?: boolean
  rows: readonly Worktree[]
  collapsedGroups: ReadonlySet<string>
  sortBy: WorkspaceSortBy
  repoHostIdByRepoId: ReadonlyMap<string, ExecutionHostId>
  search: string
  showPaused: boolean
  lastVisited: LastVisitedWorktreeOnHost | null
  lineageStores: MobileLineageStores
  paused?: boolean
}): HostBotSections {
  const {
    listings,
    loading = false,
    discoveryFailed = false,
    rows,
    collapsedGroups,
    sortBy,
    repoHostIdByRepoId,
    search,
    showPaused,
    lastVisited,
    paused = false
  } = args
  const loadingKey = `bots:loading:${args.hostId ?? ''}`
  const pendingLoadingKeys = useMemo(
    () => (loading && !paused ? new Set([loadingKey]) : NO_PENDING_KEYS),
    [loading, paused, loadingKey]
  )
  const showLoading = useSlowPendingKeys(pendingLoadingKeys, BOTS_LOADING_DELAY_MS).has(loadingKey)
  const alwaysShowAllBots = useAlwaysShowAllBots()
  const opens = useHostBotListOpens(args.hostId)
  const pausedOpen = alwaysShowAllBots || opens.has(HOST_BOTS_PAUSED_OPEN_KEY)
  const searching = search.trim() !== ''
  const effectiveListings = useMemo(
    () =>
      alwaysShowAllBots
        ? listings.map((listing) =>
            listing.kind === 'listed' && listing.view?.hidePausedBots
              ? { ...listing, view: { ...listing.view, hidePausedBots: false } }
              : listing
          )
        : listings,
    [alwaysShowAllBots, listings]
  )
  const folds = useMemo(
    () =>
      phoneBotFolds(
        collapsedGroups,
        effectiveListings,
        searching ? null : opens,
        alwaysShowAllBots
      ),
    [collapsedGroups, effectiveListings, searching, opens, alwaysShowAllBots]
  )
  const chatInputs = useHostBotChatListInputs({
    client: args.client,
    pairedHostId: args.hostId,
    hostCapabilities: args.hostCapabilities,
    listings: effectiveListings,
    opens,
    pausedOpen,
    paused
  })
  const t = useMobileTranslation()
  const searchesOwnBots =
    searching &&
    listings.some(
      (listing) =>
        listing.kind === 'listed' &&
        listing.hostId === LOCAL_EXECUTION_HOST_ID &&
        listing.bots.length > 0
    )
  const purposes = useBotPurposes(
    args.client,
    args.hostId,
    LOCAL_EXECUTION_HOST_ID,
    searchesOwnBots && args.connected && !paused
  )
  const queryClient = useQueryClient()
  const rowsLive = useMemo(() => rows.some(hasWorktreeAgentState), [rows])
  const live = rowsLive && args.listingsLive
  const heldRows = useMemo(() => {
    const kept = live ? null : keptBots(queryClient, keptBotRowsFamily, args.hostId)
    return kept
      ? { places: new Map(kept.order.map((key, at) => [key, at])), capped: new Set(kept.capped) }
      : undefined
  }, [live, queryClient, args.hostId])
  const sections = useMemo(
    () =>
      buildHostBotSections({
        rows,
        listings: effectiveListings,
        loading: loading && !paused,
        showLoading,
        discoveryFailed: discoveryFailed && !paused,
        collapsedGroups: folds,
        sortBy,
        repoHostIdByRepoId,
        search,
        showPaused,
        pausedOpen,
        heldRows,
        purposes,
        drawRow: drawBotRow(lastVisited),
        lineageStores: args.lineageStores,
        ...chatInputs,
        t
      }),
    [
      rows,
      effectiveListings,
      loading,
      paused,
      showLoading,
      discoveryFailed,
      folds,
      sortBy,
      repoHostIdByRepoId,
      search,
      showPaused,
      pausedOpen,
      heldRows,
      purposes,
      lastVisited,
      args.lineageStores,
      chatInputs,
      t
    ]
  )
  const drawnRows = useMemo(() => {
    const all = sections.sections[0]?.data
    return live && !searching && all
      ? { order: botRowKeys(all), capped: botRowKeys(sections.capped?.data ?? all) }
      : null
  }, [sections, live, searching])
  useKeepBots(keptBotRowsFamily, args.hostId, drawnRows)
  usePublishedBotStatuses(args.hostId, listings, sections.sections, paused)
  return sections
}

function botRowKeys(items: readonly WorkspaceListItem[]): string[] {
  return items.flatMap(({ view }) =>
    (view.botFacts || view.botGroupFacts) && view.sectionListKey ? [view.sectionListKey] : []
  )
}

/** The list's folds with each bot's the phone's own: folded until opened here, open while searching. */
function phoneBotFolds(
  collapsedGroups: ReadonlySet<string>,
  listings: readonly HostBotListing[],
  opens: ReadonlySet<string> | null,
  alwaysShowAllBots: boolean
): ReadonlySet<string> {
  const folds = new Set(collapsedGroups)
  if (alwaysShowAllBots) {
    folds.delete(BOTS_GROUP_KEY)
  }
  for (const listing of listings) {
    if (listing.kind !== 'listed') {
      continue
    }
    for (const bot of listing.bots) {
      const key = hostBotFoldKey(listing.hostId, bot.folderWorkspaceId)
      if (opens && !opens.has(key)) {
        folds.add(key)
      } else {
        folds.delete(key)
      }
    }
  }
  return folds
}
