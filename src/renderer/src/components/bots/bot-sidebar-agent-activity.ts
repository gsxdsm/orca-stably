import { createAgentStatusEpochSelector } from '@/lib/agent-status/evidence/agent-status-epoch-selector'
import type { AppState } from '@/store/types'
import {
  selectActivityStampsFor,
  selectWorkspaceLastActivityAt
} from '@/store/slices/worktrees/session/workspace-activity-stamps'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/groups/bot-group'
import type { BotSidebarEntry } from '../../../../shared/bots/sidebar/bot-sidebar-entries'
import type { BotSidebarSortBy } from '../../../../shared/bots/sidebar/bot-sidebar-view'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { getFolderWorkspaceHostIdentity } from '../../../../shared/folder-workspaces/folder-workspace-worktree'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import type { Worktree } from '../../../../shared/worktree/types'

export const NO_BOT_AGENT_ACTIVITY: ReadonlyMap<string, number> = new Map()

/** Latest real agent/chat evidence timestamp per `(hostId, worktreeId)` so daemon-restart folder stamps don't scramble bot order. */
export const createBotAgentActivitySelector = () =>
  createAgentStatusEpochSelector(
    (
      state: Pick<AppState, 'agentStatusEpoch' | 'agentStatusByPaneKey'>
    ): ReadonlyMap<string, number> => {
      const latestByHome = new Map<string, number>()
      for (const status of state.agentStatusByPaneKey.values()) {
        if (!status.worktreeId) {
          continue
        }
        const at = status.evidenceObservedAt ?? status.turnEndedAt ?? status.updatedAt
        if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) {
          continue
        }
        const hostId = status.connectionId
          ? toRuntimeExecutionHostId(status.connectionId)
          : LOCAL_EXECUTION_HOST_ID
        const key = `${hostId}\0${status.worktreeId}`
        const prev = latestByHome.get(key) ?? 0
        if (at > prev) {
          latestByHome.set(key, at)
        }
      }
      return latestByHome
    }
  )

/** When bots span multiple machines and none have a saved manual drag order, default manual to smart. */
export function resolveEffectiveBotSortBy(
  sortBy: BotSidebarSortBy,
  entries: readonly BotSidebarEntry<Bot, BotGroup, FolderWorkspace>[]
): BotSidebarSortBy {
  if (sortBy !== 'manual' || entries.length <= 1) {
    return sortBy
  }
  const hosts = new Set<ExecutionHostId>()
  let hasManualOrder = false
  for (const entry of entries) {
    hosts.add(entry.kind === 'bot' ? entry.bot.hostId : entry.group.hostId)
    const order = entry.kind === 'bot' ? entry.bot.sidebarOrder : entry.group.sidebarOrder
    if (typeof order === 'number') {
      hasManualOrder = true
      break
    }
  }
  return !hasManualOrder && hosts.size > 1 ? 'smart' : sortBy
}

/** Prefer live agent/chat timestamps so daemon-restart folder timestamps never scramble order. */
export function resolveBotEntryActivityAt(
  entry: BotSidebarEntry<Bot, BotGroup, FolderWorkspace>,
  workers: readonly Worktree[],
  agentActivityByHome: ReadonlyMap<string, number>,
  activityStamps: Pick<AppState, 'worktreeActivityStamps' | 'folderActivityStamps'>
): number {
  const entryHostId = entry.kind === 'bot' ? entry.bot.hostId : entry.group.hostId
  const liveAgentAt = Math.max(
    agentActivityByHome.get(`${entryHostId}\0${folderWorkspaceKey(entry.home.id)}`) ?? 0,
    ...workers.map(
      (worker) => agentActivityByHome.get(`${worker.hostId ?? entryHostId}\0${worker.id}`) ?? 0
    )
  )
  if (liveAgentAt > 0) {
    return liveAgentAt
  }
  return Math.max(
    selectWorkspaceLastActivityAt(
      activityStamps.folderActivityStamps,
      entry.home,
      getFolderWorkspaceHostIdentity(entry.home)
    ),
    entry.kind === 'bot' && typeof entry.bot.chatStartedAt === 'number'
      ? entry.bot.chatStartedAt
      : 0,
    entry.kind === 'group' ? (entry.group.latest?.at ?? 0) : 0,
    ...workers.map((worker) =>
      selectWorkspaceLastActivityAt(selectActivityStampsFor(activityStamps, worker.id), worker)
    )
  )
}
