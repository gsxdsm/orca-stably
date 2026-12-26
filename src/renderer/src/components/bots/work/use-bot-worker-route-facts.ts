import { useSyncExternalStore } from 'react'
import {
  isDisconnectedRuntimeHostState,
  runtimeHostConnectionStateForEntry
} from '@/runtime/hosts/connections/runtime-host-connection-state'
import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { runtimeHostStatusEntry } from '@/store/slices/runtime-status/views/runtime-host-status-entry'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import {
  isRuntimeHostContactRevoked,
  lastVerifiedRuntimeStatus
} from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import {
  isRelayedThroughAny,
  parseRelayedWslHostEnvironmentId
} from '../../../../../shared/remote-runtime/relay/relayed-wsl-host-id'
import {
  isFollowableRelayedWslHost,
  relayedWslHostsSnapshot,
  subscribeRelayedWslHosts
} from '../../../../../shared/remote-runtime/relay/relayed-wsl-hosts'
import type { RelayedWslHostView } from '../../../../../shared/remote-runtime/relay/relayed-wsl-host-view'
import { OWN_LINEAGE_STORE_KEY } from '../../../../../shared/worktree/lineage/cross-store-lineage-resolution'

export type BotWorkerRouteFacts = {
  installationByStoreKey: ReadonlyMap<string, string>
  liveEnvironmentIds: ReadonlySet<string>
}

let cachedRouteFacts: (BotWorkerRouteFacts & { key: string }) | null = null

function isDirectEnvironmentLive(statuses: RuntimeStatuses, environmentId: string): boolean {
  const connection = runtimeHostConnectionStateForEntry(
    runtimeHostStatusEntry(statuses, environmentId)
  )
  return connection === 'connected' || connection === 'workspace-window-closed'
}

/** Store installation ids and live environment ids for deduplicating dual-routed (direct + relayed)
 *  bot worker workspaces, cached by serialized identity/liveness so status probes cause no churn. */
export function selectBotWorkerRouteFacts(
  state: Pick<AppState, 'ownLineageInstallationId' | 'removedRuntimeEnvironmentIds'>,
  statuses: RuntimeStatuses,
  relayedViews: ReadonlyMap<string, RelayedWslHostView> = relayedWslHostsSnapshot()
): BotWorkerRouteFacts {
  const installationByStoreKey = new Map<string, string>()
  const liveEnvironmentIds = new Set<string>()
  const removed = state.removedRuntimeEnvironmentIds

  if (state.ownLineageInstallationId) {
    installationByStoreKey.set(OWN_LINEAGE_STORE_KEY, state.ownLineageInstallationId)
  }

  const consideredIds = new Set<string>([...statuses.keys(), ...relayedViews.keys()])
  for (const environmentId of consideredIds) {
    if (removed.has(environmentId) || isRelayedThroughAny(environmentId, removed)) {
      continue
    }
    const entry = statuses.get(environmentId)
    if (entry && isRuntimeHostContactRevoked(entry)) {
      continue
    }
    const relayedView = relayedViews.get(environmentId)
    const installationId =
      (entry ? lastVerifiedRuntimeStatus(entry)?.hostDescriptor?.installationId : undefined) ??
      relayedView?.installationId
    if (installationId) {
      installationByStoreKey.set(environmentId, installationId)
    }

    const relayedTarget = parseRelayedWslHostEnvironmentId(environmentId)
    if (relayedTarget) {
      const machineLive = isDirectEnvironmentLive(statuses, relayedTarget.pairedEnvironmentId)
      const viewFollowable = relayedView ? isFollowableRelayedWslHost(relayedView) : true
      const ownDisconnected = entry
        ? isDisconnectedRuntimeHostState(runtimeHostConnectionStateForEntry(entry))
        : false
      if (machineLive && viewFollowable && !ownDisconnected) {
        liveEnvironmentIds.add(environmentId)
      }
    } else if (isDirectEnvironmentLive(statuses, environmentId)) {
      liveEnvironmentIds.add(environmentId)
    }
  }

  const key = JSON.stringify([
    [...installationByStoreKey].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    [...liveEnvironmentIds].sort()
  ])
  if (cachedRouteFacts?.key === key) {
    return cachedRouteFacts
  }
  cachedRouteFacts = { key, installationByStoreKey, liveEnvironmentIds }
  return cachedRouteFacts
}

export function useBotWorkerRouteFacts(): BotWorkerRouteFacts {
  const relayedViews = useSyncExternalStore(
    subscribeRelayedWslHosts,
    relayedWslHostsSnapshot,
    relayedWslHostsSnapshot
  )
  return useAppStoreWithHostStatuses((s, statuses) =>
    selectBotWorkerRouteFacts(s, statuses, relayedViews)
  )
}
