import { expect, it, vi } from 'vitest'
import { MOBILE_DESKTOP_RELAY_RUNTIME_CAPABILITY } from '../../../../../../src/shared/remote-runtime/relay/mobile-desktop-relay-contract'
import { createFakeRpcClient } from '../../../../mobile-web-shell/test-support/bridge-host-test-fakes'
import { resolveMobileWebhookRemoteTarget } from './use-mobile-webhook-target'

vi.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) }
}))
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() }
}))

it('resolves remote webhook targets to the relayed server client or marks offline cleanly', () => {
  const pairedHostClient = createFakeRpcClient()
  const ready = resolveMobileWebhookRemoteTarget({
    remoteHost: {
      environmentId: 'env-orca-ha',
      installationId: 'inst-orca-ha',
      label: 'orca-ha',
      botName: 'Alert Triage'
    },
    pairedHostId: 'mac-studio',
    pairedHostClient,
    hostCapabilities: [MOBILE_DESKTOP_RELAY_RUNTIME_CAPABILITY],
    directPairings: new Map([['mac-studio', { installationId: 'inst-mac-studio' }]]),
    relayHosts: [
      {
        hostId: 'runtime:env-orca-ha',
        label: 'orca-ha',
        health: 'available',
        relay: 'ready',
        installationId: 'inst-orca-ha'
      }
    ],
    chatBotName: 'Studio Bot'
  })
  expect(ready.offline).toBe(false)
  expect(ready.client).not.toBeNull()
  expect(ready.botName).toBe('Alert Triage')

  const unavailable = resolveMobileWebhookRemoteTarget({
    remoteHost: {
      environmentId: 'env-orca-ha',
      installationId: 'inst-orca-ha',
      label: 'orca-ha',
      botName: 'Alert Triage'
    },
    pairedHostId: 'mac-studio',
    pairedHostClient,
    hostCapabilities: [MOBILE_DESKTOP_RELAY_RUNTIME_CAPABILITY],
    directPairings: new Map([['mac-studio', { installationId: 'inst-mac-studio' }]]),
    relayHosts: [
      {
        hostId: 'runtime:env-orca-ha',
        label: 'orca-ha',
        health: 'disconnected',
        relay: 'unavailable',
        installationId: 'inst-orca-ha'
      }
    ],
    chatBotName: 'Studio Bot'
  })
  expect(unavailable.offline).toBe(true)
  expect(unavailable.client).toBeNull()
  expect(unavailable.botName).toBe('Alert Triage')
})
