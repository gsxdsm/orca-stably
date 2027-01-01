import { describe, expect, it } from 'vitest'
import type { RuntimeEnvironmentStatus } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import { toRelayedWslHostEnvironmentId } from '../../../../../shared/remote-runtime/relay/relayed-wsl-host-id'
import type { RelayedWslHostView } from '../../../../../shared/remote-runtime/relay/relayed-wsl-host-view'
import { selectBotWorkerRouteFacts } from './use-bot-worker-statuses'

function connectedStatus(installationId: string, checkedAt = 1000): RuntimeEnvironmentStatus {
  return {
    checkedAt,
    status: {
      runtimeId: `rt-${installationId}`,
      hostDescriptor: { installationId }
    } as RuntimeEnvironmentStatus['status']
  }
}

function disconnectedStatus(
  environmentId: string,
  installationId: string,
  checkedAt = 1000
): RuntimeEnvironmentStatus {
  const status = {
    runtimeId: `rt-${installationId}`,
    hostDescriptor: { installationId }
  } as RuntimeEnvironmentStatus['status']
  return {
    checkedAt,
    status: null,
    snapshot: {
      environmentId,
      pairingRevision: 1,
      sequence: 1,
      checkedAt,
      status,
      verification: 'unavailable',
      transport: 'disconnected'
    }
  }
}

describe('selectBotWorkerRouteFacts', () => {
  const ENV_STUDIO = 'env-studio'
  const ENV_HA = 'env-ha'
  const ENV_RELAYED_STUDIO = toRelayedWslHostEnvironmentId({
    pairedEnvironmentId: ENV_HA,
    hostEnvironmentId: ENV_STUDIO
  })

  it('maps installationId and liveness for direct and relayed paired servers, including relayed view fallback', () => {
    const relayedView: RelayedWslHostView = {
      environmentId: ENV_RELAYED_STUDIO,
      pairedEnvironmentId: ENV_HA,
      pairedName: 'Fusion Orca',
      label: 'FusionStudio',
      distro: '',
      relay: 'ready',
      installationId: 'inst-studio'
    }
    const state = {
      ownLineageInstallationId: 'inst-mac',
      removedRuntimeEnvironmentIds: new Set<string>()
    }
    // Relayed host has not completed status.get yet, so its installationId comes from relayedViews.
    const statuses = new Map<string, RuntimeEnvironmentStatus>([
      [ENV_STUDIO, connectedStatus('inst-studio')],
      [ENV_HA, connectedStatus('inst-ha')]
    ])
    const relayedViews = new Map([[ENV_RELAYED_STUDIO, relayedView]])

    const facts = selectBotWorkerRouteFacts(state, statuses, relayedViews)
    expect(facts.installationByStoreKey.get('')).toBe('inst-mac')
    expect(facts.installationByStoreKey.get(ENV_STUDIO)).toBe('inst-studio')
    expect(facts.installationByStoreKey.get(ENV_RELAYED_STUDIO)).toBe('inst-studio')
    expect(facts.liveEnvironmentIds.has(ENV_STUDIO)).toBe(true)
    expect(facts.liveEnvironmentIds.has(ENV_RELAYED_STUDIO)).toBe(true)

    // A status probe that updates checkedAt without changing identity or liveness returns the cached object.
    const refreshedStatuses = new Map<string, RuntimeEnvironmentStatus>([
      [ENV_STUDIO, connectedStatus('inst-studio', 2000)],
      [ENV_HA, connectedStatus('inst-ha', 2000)]
    ])
    expect(selectBotWorkerRouteFacts(state, refreshedStatuses, relayedViews)).toBe(facts)
  })

  it('marks a disconnected direct pairing offline while keeping a live relayed route eligible', () => {
    const relayedView: RelayedWslHostView = {
      environmentId: ENV_RELAYED_STUDIO,
      pairedEnvironmentId: ENV_HA,
      pairedName: 'Fusion Orca',
      label: 'FusionStudio',
      distro: '',
      relay: 'ready',
      installationId: 'inst-studio'
    }
    const state = {
      ownLineageInstallationId: 'inst-mac',
      removedRuntimeEnvironmentIds: new Set<string>()
    }
    const statuses = new Map<string, RuntimeEnvironmentStatus>([
      [ENV_STUDIO, disconnectedStatus(ENV_STUDIO, 'inst-studio')],
      [ENV_HA, connectedStatus('inst-ha')],
      [ENV_RELAYED_STUDIO, connectedStatus('inst-studio')]
    ])
    const relayedViews = new Map([[ENV_RELAYED_STUDIO, relayedView]])

    const facts = selectBotWorkerRouteFacts(state, statuses, relayedViews)
    expect(facts.installationByStoreKey.get(ENV_STUDIO)).toBe('inst-studio')
    expect(facts.installationByStoreKey.get(ENV_RELAYED_STUDIO)).toBe('inst-studio')
    expect(facts.liveEnvironmentIds.has(ENV_STUDIO)).toBe(false)
    expect(facts.liveEnvironmentIds.has(ENV_RELAYED_STUDIO)).toBe(true)
  })
})
