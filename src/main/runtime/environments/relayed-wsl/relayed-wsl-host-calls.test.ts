// A relayed WSL host is called only through a paired machine that said it relays this client: an
// older one ignores `executionHost` and would run the call on itself.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ORCHESTRATION_CONTRACT_VERSION } from '#shared/orchestration/orchestration-runtime-capabilities'
import { RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY } from '#shared/remote-runtime/relay/mobile-desktop-relay-contract'
import { orchestrationMigrationFence } from '../../rpc/orchestration/compatibility/orchestration-contract-fence'
import {
  parseRelayedWslHostEnvironmentId,
  toRelayedWslHostEnvironmentId
} from '#shared/remote-runtime/relay/relayed-wsl-host-id'

const { snapshots, sent, disconnected, replyMeta, refusal, rejection } = vi.hoisted(() => {
  const calls: unknown[][] = []
  const refusal: { next: { code: string; message: string } | null } = { next: null }
  const rejection: { next: Error | null } = { next: null }
  return {
    rejection,
    snapshots: new Map<string, unknown>(),
    sent: calls,
    disconnected: new Set<string>(),
    replyMeta: { runtimeId: 'wsl-runtime' },
    refusal
  }
})
vi.mock('../connections/runtime-environment-request-connections', () => ({
  getRuntimeEnvironmentStatusSnapshot: (id: string) => snapshots.get(id) ?? null
}))
const { holdsCleared } = vi.hoisted(() => {
  const cleared: (string | undefined)[] = []
  return { holdsCleared: cleared }
})
vi.mock('../connections/runtime-environment-relay-link', () => ({
  clearRelayDialHolds: (environmentId?: string) => holdsCleared.push(environmentId)
}))
vi.mock('./relayed-wsl-host-connection', () => ({
  beginRelayedWslHostListRead: () => () => {},
  relistRelayedWslHostsOnNextReady: () => {},
  relayedWslHostConnection: (environmentId: string, connection: unknown) => ({
    request: async (...args: unknown[]) => {
      sent.push([environmentId, connection, ...args])
      const thrown = rejection.next
      rejection.next = null
      if (thrown) {
        throw thrown
      }
      const error = refusal.next
      refusal.next = null
      if (error) {
        return { id: 'r', ok: false, error, _meta: { runtimeId: 'windows-runtime' } }
      }
      const result = args[0] === 'status.get' ? { runtimeId: 'wsl-runtime' } : { hosts: [] }
      return { id: 'r', ok: true, result, _meta: { ...replyMeta } }
    }
  })
}))
vi.mock('../connectivity/runtime-environment-manual-disconnect', () => ({
  isRuntimeEnvironmentManuallyDisconnected: (id: string) => disconnected.has(id)
}))
vi.mock('#shared/remote-runtime/host-store/runtime-environment-store', () => ({
  resolveEnvironment: async (_path: string, id: string) => ({
    id,
    name: 'Windows',
    pairingRevision: 3,
    runtimeId: 'windows-runtime'
  }),
  listEnvironments: async () => [
    { id: 'windows', name: 'Windows' },
    { id: 'old-mac', name: 'Old Mac' }
  ]
}))
vi.mock('#shared/remote-runtime/host-catalog/runtime-environments', async (actual) => ({
  ...(await actual<object>()),
  getPreferredPairedRuntimeConnection: (environment: { id: string }) => ({ via: environment.id })
}))

const { callRelayedWslHost, connectRelayedWslHost, relayedWslMachineOffline } =
  await import('./relayed-wsl-host-calls')
const { listRelayedWslHosts } = await import('./relayed-wsl-host-list')
const { relayedWslHostsFrom } = await import('#shared/remote-runtime/relay/relayed-wsl-host-rows')
const { forgetRelayedWslHostIdleMarksExcept } = await import('./relayed-wsl-host-idle-marks')
const { clearRelayedWslHostRuntimeIdsForTests } = await import('./relayed-wsl-host-runtime-ids')

const relaying = (capabilities: string[], verification = 'verified') => ({
  verification,
  status: { capabilities }
})
const target = { pairedEnvironmentId: 'windows', hostEnvironmentId: 'wsl:Ubuntu' }

beforeEach(() => {
  snapshots.clear()
  sent.length = 0
  disconnected.clear()
  forgetRelayedWslHostIdleMarksExcept(new Set())
  clearRelayedWslHostRuntimeIdsForTests()
  replyMeta.runtimeId = 'wsl-runtime'
  refusal.next = null
  rejection.next = null
})

describe('relayed WSL host calls', () => {
  it('refuses a disconnected machine, and sends a vouched one the call naming its host', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    disconnected.add('windows')
    expect(await callRelayedWslHost('/data', target, { method: 'repo.list' })).toMatchObject({
      ok: false,
      error: { code: 'runtime_manually_disconnected', data: { requestSent: false } }
    })
    disconnected.clear()
    await listRelayedWslHosts('/data')
    sent.length = 0
    await callRelayedWslHost('/data', target, { method: 'repo.list', params: { a: 1 } })
    expect(sent).toEqual([
      [
        'windows',
        { via: 'windows' },
        'repo.list',
        { a: 1 },
        15_000,
        { executionHost: 'runtime:wsl%3AUbuntu' },
        undefined,
        // Untagged and not listed idle: the machine counts it as use of the host.
        { idlePassive: false }
      ]
    ])
  })

  it('wakes no host for an untagged call sent before its machine listed its hosts', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    await callRelayedWslHost('/data', target, { method: 'repo.list' })
    refusal.next = { code: 'internal_error', message: 'the list failed' }
    await listRelayedWslHosts('/data')
    await callRelayedWslHost('/data', target, { method: 'repo.list' })
    const calls = sent.filter((args) => args[2] === 'repo.list')
    expect(calls.map((args) => args.at(-1))).toEqual([{ idlePassive: true }, { idlePassive: true }])
  })

  it('wakes the host for a click made before its machine listed its hosts', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    // The machine wakes a host for a status read only rarely, so another read goes first.
    await callRelayedWslHost('/data', target, { method: 'status.get', wake: true })
    await callRelayedWslHost('/data', target, { method: 'repo.list', wake: true })
    expect(sent.map((args) => [args[2], args.at(-1)])).toEqual([
      ['ui.get', { idlePassive: false }],
      ['status.get', { idlePassive: false }],
      ['repo.list', { idlePassive: false }]
    ])
  })

  it('lists only a vouched machine’s well-formed WSL rows, under ids naming both', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    await listRelayedWslHosts('/data')
    // The machine that never vouched is not even asked.
    expect(sent.map((args) => args[0])).toEqual(['windows'])

    const rows = relayedWslHostsFrom(
      { id: 'windows', name: 'Windows' },
      {
        hosts: [
          {
            hostId: 'runtime:wsl%3AUbuntu',
            label: 'Ubuntu',
            relay: 'ready',
            wsl: { distro: 'Ubuntu' }
          },
          { hostId: 'runtime:paired-mac', label: 'Mac', relay: 'ready' },
          { hostId: 'ssh:box', label: 'Box', relay: 'ready', wsl: { distro: 'Box' } },
          { hostId: 'runtime:x', label: 'X', relay: 'sure', wsl: { distro: 'X' } },
          {
            hostId: 'runtime:wsl-old',
            label: 'Old',
            relay: 'ready',
            wsl: { distro: 'Debian', clientsNeedUpdate: true }
          },
          {
            hostId: 'runtime:wsl-idle',
            label: 'Idle',
            relay: 'ready',
            wsl: { distro: 'Alpine', idle: true }
          }
        ]
      }
    )
    expect(rows).toEqual([
      {
        environmentId: toRelayedWslHostEnvironmentId(target),
        pairedEnvironmentId: 'windows',
        pairedName: 'Windows',
        label: 'Ubuntu',
        distro: 'Ubuntu',
        relay: 'ready'
      },
      {
        environmentId: toRelayedWslHostEnvironmentId({
          pairedEnvironmentId: 'windows',
          hostEnvironmentId: 'wsl-old'
        }),
        pairedEnvironmentId: 'windows',
        pairedName: 'Windows',
        label: 'Old',
        distro: 'Debian',
        relay: 'ready',
        needsUpdate: true
      },
      {
        environmentId: toRelayedWslHostEnvironmentId({
          pairedEnvironmentId: 'windows',
          hostEnvironmentId: 'wsl-idle'
        }),
        pairedEnvironmentId: 'windows',
        pairedName: 'Windows',
        label: 'Idle',
        distro: 'Alpine',
        relay: 'ready',
        idle: true
      }
    ])
    expect(parseRelayedWslHostEnvironmentId(rows[0]!.environmentId)).toEqual(target)
  })

  it('refuses a call made for an older pairing, or expecting a runtime it cannot have seen', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    const call = { method: 'repo.list', expectedEnvironmentPairingRevision: 2 }
    expect(await callRelayedWslHost('/data', target, call)).toMatchObject({
      ok: false,
      error: { code: 'runtime_environment_changed' }
    })
    const expecting = { method: 'repo.list', expectedEnvironmentRuntimeId: 'windows-runtime' }
    expect(await callRelayedWslHost('/data', target, expecting)).toMatchObject({
      ok: false,
      error: { code: 'runtime_environment_changed' }
    })
    expect(sent).toEqual([])
    await callRelayedWslHost('/data', target, {
      method: 'repo.list',
      expectedEnvironmentPairingRevision: 3
    })
    expect(sent).toHaveLength(1)
  })

  it('accepts a runtime expectation only once the host answered status with that runtime', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    const expecting = { method: 'repo.list', expectedEnvironmentRuntimeId: 'wsl-runtime' }
    expect(await callRelayedWslHost('/data', target, expecting)).toMatchObject({ ok: false })
    await callRelayedWslHost('/data', target, { method: 'status.get' })
    expect(await callRelayedWslHost('/data', target, expecting)).toMatchObject({ ok: true })
    const stale = { method: 'repo.list', expectedEnvironmentRuntimeId: 'older-runtime' }
    expect(await callRelayedWslHost('/data', target, stale)).toMatchObject({
      ok: false,
      error: { code: 'runtime_environment_changed' }
    })
    expect(sent.map((args) => args[2])).toEqual(['status.get', 'repo.list'])
  })
  it('follows the host’s runtime across a restart from any reply, never the machine’s own', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    await callRelayedWslHost('/data', target, { method: 'status.get' })
    replyMeta.runtimeId = 'wsl-restarted'
    await callRelayedWslHost('/data', target, { method: 'repo.list' })
    // A reply the paired machine answered itself names its own runtime.
    replyMeta.runtimeId = 'windows-runtime'
    await callRelayedWslHost('/data', target, { method: 'repo.list' })
    const pinned = (runtimeId: string) =>
      callRelayedWslHost('/data', target, {
        method: 'repo.list',
        expectedEnvironmentRuntimeId: runtimeId
      })
    expect(await pinned('wsl-restarted')).toMatchObject({ ok: true })
    expect(await pinned('wsl-runtime')).toMatchObject({ ok: false })
  })

  it('names the machine, not "your computer", when the machine can’t reach its host', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    refusal.next = {
      code: 'remote_runtime_unavailable',
      message: 'The WSL host Ubuntu is stopped. … on your computer.'
    }
    const response = await callRelayedWslHost('/data', target, { method: 'terminal.create' })
    expect(response).toMatchObject({
      ok: false,
      error: { message: expect.stringMatching(/start it in Orca on Windows/) }
    })
    expect(JSON.stringify(response)).not.toContain('your computer')
  })

  it('never updates a host it reaches through another computer', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    for (const method of ['updater.check', 'updater.download', 'updater.install']) {
      expect(await callRelayedWslHost('/data', target, { method })).toMatchObject({
        ok: false,
        error: { code: 'forbidden' }
      })
    }
    expect(sent).toEqual([])
  })

  it('lifts its machine’s Relay dial hold on a Connect aimed at the relayed host', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    await connectRelayedWslHost('/data', target)
    expect(holdsCleared).toEqual(['windows'])
    expect(sent.map((args) => args[2])).toEqual(['ui.get', 'status.get'])
  })

  it('answers a Connect with its status read, whatever its waking call answered', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    refusal.next = { code: 'remote_runtime_unavailable', message: 'asleep' }
    expect(await connectRelayedWslHost('/data', target)).toMatchObject({
      ok: true,
      result: { runtimeId: 'wsl-runtime' }
    })
    expect(sent.map((args) => args[2])).toEqual(['ui.get', 'status.get'])
  })

  it('still reads the status when its waking call times out or finds no socket', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    rejection.next = new Error('timed out')
    expect(await connectRelayedWslHost('/data', target)).toMatchObject({ ok: true })
    expect(sent.map((args) => args[2])).toEqual(['ui.get', 'status.get'])
  })

  it('stamps the current orchestration contract on relayed worker dismiss/stop mutations and passes the host contract fence', async () => {
    snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
    const ackParams = {
      party: 'orca_session_id:sess-1',
      settlements: [{ dispatchId: 'disp-old', settlement: 'settlement:old' }],
      acknowledged: true
    }
    await callRelayedWslHost('/data', target, {
      method: 'orchestration.workerDockAcknowledge',
      params: ackParams
    })
    const ackEnvelope = sent[0][5] as {
      executionHost: string
      orchestrationContractVersion?: number
    }
    expect(ackEnvelope).toEqual({
      executionHost: 'runtime:wsl%3AUbuntu',
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION
    })
    expect(
      orchestrationMigrationFence(
        {
          id: 'req-1',
          authToken: '',
          method: 'orchestration.workerDockAcknowledge',
          params: ackParams,
          orchestrationContractVersion: ackEnvelope.orchestrationContractVersion
        },
        { runtimeId: 'wsl-runtime' }
      )
    ).toBeUndefined()

    sent.length = 0
    await callRelayedWslHost('/data', target, {
      method: 'orchestration.workerStop',
      params: { dispatch: 'disp-old' },
      orchestrationRequestId: 'stop-req-1'
    })
    expect(sent[0][5]).toEqual({
      executionHost: 'runtime:wsl%3AUbuntu',
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
      orchestrationRequestId: 'stop-req-1'
    })

    sent.length = 0
    await callRelayedWslHost('/data', target, {
      method: 'orchestration.workerDockRead',
      params: { party: 'orca_session_id:sess-1' }
    })
    expect(sent[0][5]).toEqual({
      executionHost: 'runtime:wsl%3AUbuntu'
    })
  })
})

// Offline keeps what the machine last listed; a refusal or retirement withdraws it.
it('counts a machine offline only while it is unreachable, never once it refused this client', () => {
  expect(relayedWslMachineOffline('windows')).toBe(true)
  snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY], 'unavailable'))
  expect(relayedWslMachineOffline('windows')).toBe(true)
  snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY], 'blocked'))
  expect(relayedWslMachineOffline('windows')).toBe(false)
  snapshots.set('windows', { ...relaying([], 'unavailable'), retired: true })
  expect(relayedWslMachineOffline('windows')).toBe(false)
  snapshots.set('windows', relaying([RUNTIME_CLIENT_RELAY_RUNTIME_CAPABILITY]))
  expect(relayedWslMachineOffline('windows')).toBe(false)
})
