import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../execution-host/execution-host'
import type { FolderWorkspace } from '../../folder-workspaces/folder-workspace-types'
import { parseRelayedWslHostEnvironmentId } from '../../remote-runtime/relay/relayed-wsl-host-id'
import { folderWorkspaceKey } from '../../workspace/identity/workspace-scope'
import { getWorktreeHostIdentity } from '../../worktree/host-qualified-identity'
import { lineageStoreKeyOfRow } from '../../worktree/lineage/cross-store-lineage-resolution'
import type { Worktree } from '../../worktree/types'

export type BotWorkerDedupe = {
  /** Canonical key collapsing the same workspace seen through multiple host routes (direct + relayed). */
  canonicalKey: (row: Pick<Worktree, 'id' | 'hostId' | 'runtimeOwnerEnvironmentId'>) => string
  /** Whether a host route is currently live; live routes beat offline ones. */
  isHostLive?: (hostId: ExecutionHostId) => boolean
  /** Tie-breaker when liveness and route directness match (e.g. the bot's own hostId). */
  preferredHostId?: ExecutionHostId
}

/** Higher ranks win when the same workspace is reachable over multiple routes: local > direct > relayed. */
function worktreeHostRouteRank(hostId: ExecutionHostId): number {
  if (hostId === LOCAL_EXECUTION_HOST_ID) {
    return 2
  }
  const parsed = parseExecutionHostId(hostId)
  if (
    parsed?.kind === 'runtime' &&
    parseRelayedWslHostEnvironmentId(parsed.environmentId) !== null
  ) {
    return 0
  }
  return 1
}

function rowExecutionHostId(row: Pick<Worktree, 'hostId'>): ExecutionHostId {
  return row.hostId ?? LOCAL_EXECUTION_HOST_ID
}

function outranksWorkerRoute(
  candidate: Worktree,
  current: Worktree,
  dedupe: BotWorkerDedupe
): boolean {
  const candidateHost = rowExecutionHostId(candidate)
  const currentHost = rowExecutionHostId(current)
  const candidateLive = dedupe.isHostLive ? Number(dedupe.isHostLive(candidateHost)) : 1
  const currentLive = dedupe.isHostLive ? Number(dedupe.isHostLive(currentHost)) : 1
  if (candidateLive !== currentLive) {
    return candidateLive > currentLive
  }
  const candidateRoute = worktreeHostRouteRank(candidateHost)
  const currentRoute = worktreeHostRouteRank(currentHost)
  if (candidateRoute !== currentRoute) {
    return candidateRoute > currentRoute
  }
  if (dedupe.preferredHostId !== undefined) {
    const candidatePref = Number(candidateHost === dedupe.preferredHostId)
    const currentPref = Number(currentHost === dedupe.preferredHostId)
    if (candidatePref !== currentPref) {
      return candidatePref > currentPref
    }
  }
  return false
}

/** Deduplicates worker workspaces by `(store installationId, worktree.id)`, falling back to host identity
 *  when a store's installationId is unknown so distinct servers never collapse. */
export function createBotWorkerDedupe(input: {
  installationByStoreKey: ReadonlyMap<string, string>
  liveEnvironmentIds?: ReadonlySet<string>
  preferredHostId?: ExecutionHostId
}): BotWorkerDedupe {
  return {
    canonicalKey: (row) => {
      const storeKey = lineageStoreKeyOfRow(row)
      const installationId =
        storeKey !== undefined ? input.installationByStoreKey.get(storeKey) : undefined
      return installationId
        ? `inst:${installationId}\0${row.id}`
        : `host:${getWorktreeHostIdentity(row)}`
    },
    ...(input.liveEnvironmentIds
      ? {
          isHostLive: (hostId: ExecutionHostId) => {
            const parsed = parseExecutionHostId(hostId)
            return !parsed || parsed.kind !== 'runtime'
              ? true
              : input.liveEnvironmentIds!.has(parsed.environmentId)
          }
        }
      : {}),
    ...(input.preferredHostId !== undefined ? { preferredHostId: input.preferredHostId } : {})
  }
}

/** Collapses duplicate routes (direct + relayed) across a bot's home children, stamped rows, and lineage edges. */
export function collapseBotWorkerRoutes(input: {
  homeCanonicalKey: string
  rawHomeChildren: readonly Worktree[]
  rawStampedRows: readonly Worktree[]
  rawChildrenOf: (parent: Pick<Worktree, 'id' | 'hostId'>) => Worktree[]
  dedupe: BotWorkerDedupe
}): {
  homeChildren: Worktree[]
  stampedRows: Worktree[]
  childrenOf: (parent: Pick<Worktree, 'id' | 'hostId' | 'runtimeOwnerEnvironmentId'>) => Worktree[]
} {
  const { homeCanonicalKey, rawHomeChildren, rawStampedRows, rawChildrenOf, dedupe } = input
  const aliasesByKey = new Map<string, Worktree[]>()
  const winnerByKey = new Map<string, Worktree>()
  const visited = new Set<string>()
  const queue = [...rawHomeChildren, ...rawStampedRows]

  for (let i = 0; i < queue.length; i += 1) {
    const row = queue[i]!
    const identity = getWorktreeHostIdentity(row)
    if (visited.has(identity)) {
      continue
    }
    visited.add(identity)
    const key = dedupe.canonicalKey(row)
    if (key === homeCanonicalKey) {
      continue
    }
    const aliases = aliasesByKey.get(key)
    if (aliases) {
      aliases.push(row)
    } else {
      aliasesByKey.set(key, [row])
    }
    const currentWinner = winnerByKey.get(key)
    if (!currentWinner || outranksWorkerRoute(row, currentWinner, dedupe)) {
      winnerByKey.set(key, row)
    }
    for (const child of rawChildrenOf(row)) {
      if (!visited.has(getWorktreeHostIdentity(child))) {
        queue.push(child)
      }
    }
  }

  const collapseRows = (rows: readonly Worktree[]): Worktree[] => {
    const seenKeys = new Set<string>()
    const collapsed: Worktree[] = []
    for (const row of rows) {
      const key = dedupe.canonicalKey(row)
      if (key === homeCanonicalKey || seenKeys.has(key)) {
        continue
      }
      seenKeys.add(key)
      collapsed.push(winnerByKey.get(key) ?? row)
    }
    return collapsed
  }

  return {
    homeChildren: collapseRows(rawHomeChildren),
    stampedRows: collapseRows(rawStampedRows),
    childrenOf: (parent) => {
      const parentKey = dedupe.canonicalKey(parent)
      const sources = aliasesByKey.get(parentKey) ?? [parent]
      const seenKeys = new Set<string>([parentKey])
      const children: Worktree[] = []
      for (const source of sources) {
        for (const child of rawChildrenOf(source)) {
          const childKey = dedupe.canonicalKey(child)
          if (childKey === homeCanonicalKey || seenKeys.has(childKey)) {
            continue
          }
          seenKeys.add(childKey)
          children.push(winnerByKey.get(childKey) ?? child)
        }
      }
      return children
    }
  }
}

/** Resolves home children, stamped rows, and child lookup for `getBotWorkerWorktrees`, applying route dedupe when supplied. */
export function resolveBotWorkerInputs(input: {
  home: Pick<FolderWorkspace, 'id' | 'connectionId' | 'executionHostId'>
  homeIdentity: string
  childrenByParentIdentity: ReadonlyMap<string, readonly Worktree[]>
  stampedRows?: readonly Worktree[]
  matchOwner?: (row: Worktree) => unknown
  belongsToBot: (row: Worktree) => boolean
  dedupe?: BotWorkerDedupe
}): {
  homeChildren: Worktree[]
  stampedRows: Worktree[]
  childrenOf: (parent: Pick<Worktree, 'id' | 'hostId' | 'runtimeOwnerEnvironmentId'>) => Worktree[]
} {
  const { home, homeIdentity, childrenByParentIdentity, matchOwner, belongsToBot, dedupe } = input
  const rawChildrenOf = (parent: Pick<Worktree, 'id' | 'hostId'>): Worktree[] =>
    (childrenByParentIdentity.get(getWorktreeHostIdentity(parent)) ?? []).filter(belongsToBot)
  const homeCanonicalKey = dedupe
    ? dedupe.canonicalKey({ id: folderWorkspaceKey(home.id), hostId: getRepoExecutionHostId(home) })
    : undefined
  const rawHomeChildren = (childrenByParentIdentity.get(homeIdentity) ?? []).filter(belongsToBot)
  const rawStampedRows =
    input.stampedRows && matchOwner
      ? input.stampedRows.filter(
          (row) =>
            !row.isArchived &&
            getWorktreeHostIdentity(row) !== homeIdentity &&
            (homeCanonicalKey === undefined || dedupe!.canonicalKey(row) !== homeCanonicalKey) &&
            Boolean(matchOwner(row))
        )
      : []
  return dedupe && homeCanonicalKey !== undefined
    ? collapseBotWorkerRoutes({
        homeCanonicalKey,
        rawHomeChildren,
        rawStampedRows,
        rawChildrenOf,
        dedupe
      })
    : { homeChildren: rawHomeChildren, stampedRows: rawStampedRows, childrenOf: rawChildrenOf }
}
