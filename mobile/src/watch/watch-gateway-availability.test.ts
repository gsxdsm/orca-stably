import { describe, expect, it, vi } from 'vitest'
import {
  createWatchConnectingTracker,
  watchGatewayEnabled,
  watchHostConnection
} from './watch-gateway-availability'

describe('watch gateway availability', () => {
  it('opens host RPC only on iOS when the native module is in the binary', () => {
    const linked = { start() {} }
    expect(watchGatewayEnabled('ios', linked)).toBe(true)
    expect(watchGatewayEnabled('ios', null)).toBe(false)
    expect(watchGatewayEnabled('android', linked)).toBe(false)
    expect(watchGatewayEnabled('web', null)).toBe(false)
    expect(watchGatewayEnabled('web', linked)).toBe(false)
  })

  it('reports offline when pairing is rejected or relay reports unreachable/offline', () => {
    expect(watchHostConnection({ state: 'connected' })).toBe('connected')
    expect(watchHostConnection({ state: 'connecting' })).toBe('connecting')
    expect(
      watchHostConnection({ state: 'reconnecting', relayHostReachability: 'connecting' })
    ).toBe('connecting')
    expect(watchHostConnection({ state: 'disconnected' })).toBe('offline')
    expect(watchHostConnection({ state: 'auth-failed' })).toBe('offline')
    expect(watchHostConnection({ state: 'reconnecting', pairingRejected: true })).toBe('offline')
    expect(
      watchHostConnection({ state: 'reconnecting', relayHostReachability: 'unreachable' })
    ).toBe('offline')
    expect(
      watchHostConnection({ state: 'reconnecting', relayHostReachability: 'host-offline' })
    ).toBe('offline')
    expect(
      watchHostConnection({ state: 'reconnecting', relayHostReachability: 'credential-refused' })
    ).toBe('offline')
    expect(
      watchHostConnection({ state: 'reconnecting', relayHostReachability: 'signed-out' })
    ).toBe('offline')
  })

  it('degrades a host stuck in connecting to offline once after the timeout', () => {
    vi.useFakeTimers()
    try {
      let expired = 0
      const tracker = createWatchConnectingTracker({
        timeoutMs: 45_000,
        onExpire: () => {
          expired += 1
        }
      })
      try {
        const connecting = { hostId: 'host-1', name: 'MacBook', connection: 'connecting' as const }
        tracker.sync([connecting])
        expect(tracker.connectionOf(connecting)).toBe('connecting')

        // Repeating sync while still connecting must not reset the timeout.
        vi.advanceTimersByTime(30_000)
        tracker.sync([connecting])
        expect(tracker.connectionOf(connecting)).toBe('connecting')

        vi.advanceTimersByTime(15_000)
        expect(tracker.connectionOf(connecting)).toBe('offline')
        expect(expired).toBe(1)

        vi.advanceTimersByTime(60_000)
        expect(expired).toBe(1)

        const connected = { hostId: 'host-1', name: 'MacBook', connection: 'connected' as const }
        tracker.sync([connected])
        expect(tracker.connectionOf(connected)).toBe('connected')
      } finally {
        tracker.stop()
      }
    } finally {
      vi.useRealTimers()
    }
  })
})
