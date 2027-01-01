import { describe, expect, it, vi } from 'vitest'

vi.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) }
}))

import type { BotChatTreeWorker } from '#shared/bots/chat-tree/bot-chat-tree'
import { chatPaneKey } from '#shared/agent-session/view/chat-pane-address'
import { openBotItemWorker } from '../../../bots/items/bot-item-worker-open'
import { createFakeRpcClient } from '../../../mobile-web-shell/test-support/bridge-host-test-fakes'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'
import type { SendRequestOptions } from '../../../transport/rpc/unvalidated-rpc-request-port'
import { serverRouteRpcClient } from '../../../worktree/execution-hosts/server-route-rpc-client'
import type { MobileSessionRouteParams } from '../../mobile-session-route'
import type { MobileGroupRoomTarget } from './mobile-group-member-room'
import { openMobileStructuredSessionWithRedirect } from './mobile-paired-server-redirect'

type MockHandler = (
  method: string,
  params?: unknown,
  options?: SendRequestOptions
) => Promise<
  { ok: true; result: unknown } | { ok: false; error: { code: string; message: string } }
>

function createMockClient(handler: MockHandler, state: 'connected' | 'disconnected' = 'connected') {
  const sendRequest = vi.fn((method: string, params?: unknown, options?: SendRequestOptions) =>
    handler(method, params, options)
  )
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: redirect tests only exercise getState, getGeneration, getLastConnectedAt, getReconnectAttempt, sendRequest, and onStateChange.
  const client = {
    getState: () => state,
    getGeneration: () => 1,
    getLastConnectedAt: () => 1_000,
    getReconnectAttempt: () => 0,
    sendRequest,
    onStateChange: () => () => {}
  } as unknown as RpcClient
  return { client, sendRequest }
}

const DISPATCH_SOURCE = {
  kind: 'sender' as const,
  party: { address: 'dispatch:ctx_296824566cf6', terminalHandle: null, orcaSessionId: null },
  messageIds: [] as const
}

describe('openMobileStructuredSessionWithRedirect', () => {
  it('boomerangs a relayed orca-ha worker running --on mac-studio back to directly paired mac-studio', async () => {
    const mac = createMockClient(async (method, params, options) => {
      const execHost = options?.envelope?.executionHost
      if (execHost === 'runtime:env_orca_ha') {
        if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
          return {
            ok: true,
            result: {
              location: null,
              pairedServer: 'env_mac_on_ha',
              pairedServerFingerprint: 'fp_mac_studio'
            }
          }
        }
        throw new Error(`unexpected relayed method: ${method}`)
      }
      if (method === 'status.get') {
        return { ok: true, result: { peerFingerprint: 'fp_mac_studio' } }
      }
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: { kind: 'chat', sessionId: 'sess-worker-1', worktreeId: 'wt-auk' }
          }
        }
      }
      if (method === 'session.tabs.list') {
        return {
          ok: true,
          result: {
            tabs: [
              {
                type: 'agent-session',
                id: 'tab-1',
                sessionId: 'sess-worker-1',
                agent: 'antigravity'
              }
            ]
          }
        }
      }
      if (method === 'session.tabs.activate') {
        return { ok: true, result: { worktree: 'wt-auk', tabs: [] } }
      }
      throw new Error(`unexpected mac method: ${method} (${JSON.stringify(params)})`)
    })

    const orcaHaClient = serverRouteRpcClient(mac.client, 'runtime:env_orca_ha')
    const outcome = await openMobileStructuredSessionWithRedirect({
      client: orcaHaClient,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_mac',
        executionHost: 'runtime:env_orca_ha',
        getAllClients: () => [{ hostId: 'host_mac', client: mac.client }]
      }
    })

    expect(outcome).toEqual({
      worktreeId: 'wt-auk',
      paneKey: chatPaneKey('sess-worker-1'),
      resolvedHost: { hostId: 'host_mac' }
    })
  })

  it('redirects from directly paired orca-ha to directly paired mac-studio by peerFingerprint', async () => {
    const orcaHa = createMockClient(async (method) => {
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: null,
            pairedServer: 'env_mac_on_ha',
            pairedServerFingerprint: 'fp_mac_studio'
          }
        }
      }
      throw new Error(`unexpected orca-ha method: ${method}`)
    })
    const mac = createMockClient(async (method) => {
      if (method === 'status.get') {
        return { ok: true, result: { peerFingerprint: 'fp_mac_studio' } }
      }
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: { kind: 'chat', sessionId: 'sess-worker-2', worktreeId: 'wt-auk' }
          }
        }
      }
      if (method === 'session.tabs.list') {
        return {
          ok: true,
          result: {
            tabs: [
              { type: 'agent-session', id: 'tab-2', sessionId: 'sess-worker-2', agent: 'claude' }
            ]
          }
        }
      }
      if (method === 'session.tabs.activate') {
        return { ok: true, result: { worktree: 'wt-auk', tabs: [] } }
      }
      throw new Error(`unexpected mac method: ${method}`)
    })

    const outcome = await openMobileStructuredSessionWithRedirect({
      client: orcaHa.client,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_orca_ha',
        getAllClients: () => [
          { hostId: 'host_orca_ha', client: orcaHa.client },
          { hostId: 'host_mac', client: mac.client }
        ]
      }
    })

    expect(outcome).toEqual({
      worktreeId: 'wt-auk',
      paneKey: chatPaneKey('sess-worker-2'),
      resolvedHost: { hostId: 'host_mac' }
    })
  })

  it('routes direct host -> relayed paired server when the target server is not directly paired', async () => {
    const mac = createMockClient(async (method, _params, options) => {
      const execHost = options?.envelope?.executionHost
      if (!execHost) {
        if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
          return {
            ok: true,
            result: {
              location: null,
              pairedServer: 'env_orca_ha',
              pairedServerFingerprint: 'fp_orca_ha'
            }
          }
        }
        throw new Error(`unexpected direct method: ${method}`)
      }
      if (execHost === 'runtime:env_orca_ha') {
        if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
          return {
            ok: true,
            result: {
              location: { kind: 'chat', sessionId: 'sess-ha-1', worktreeId: 'wt-ha' }
            }
          }
        }
        if (method === 'session.tabs.list') {
          return {
            ok: true,
            result: {
              tabs: [
                { type: 'agent-session', id: 'tab-ha', sessionId: 'sess-ha-1', agent: 'codex' }
              ]
            }
          }
        }
        if (method === 'session.tabs.activate') {
          return { ok: true, result: { worktree: 'wt-ha', tabs: [] } }
        }
      }
      throw new Error(`unexpected rpc ${execHost} ${method}`)
    })

    const outcome = await openMobileStructuredSessionWithRedirect({
      client: mac.client,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_mac',
        getAllClients: () => [{ hostId: 'host_mac', client: mac.client }]
      }
    })

    expect(outcome).toEqual({
      worktreeId: 'wt-ha',
      paneKey: chatPaneKey('sess-ha-1'),
      resolvedHost: { hostId: 'host_mac', executionHost: 'runtime:env_orca_ha' }
    })
  })

  it('redirects 3-host relayed -> relayed by matching peerFingerprint across ready relayed servers', async () => {
    const mac = createMockClient(async (method, _params, options) => {
      const execHost = options?.envelope?.executionHost
      if (!execHost) {
        if (method === 'status.get') {
          return { ok: true, result: { peerFingerprint: 'fp_mac_studio' } }
        }
        if (method === 'mobileRelay.hosts.list') {
          return {
            ok: true,
            result: {
              hosts: [
                {
                  hostId: 'runtime:env_orca_ha',
                  label: 'orca-ha',
                  health: 'connected',
                  relay: 'ready'
                },
                {
                  hostId: 'runtime:env_server_c',
                  label: 'server-c',
                  health: 'connected',
                  relay: 'ready'
                }
              ]
            }
          }
        }
        throw new Error(`unexpected direct method: ${method}`)
      }
      if (
        execHost === 'runtime:env_orca_ha' &&
        (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen')
      ) {
        return {
          ok: true,
          result: {
            location: null,
            pairedServer: 'env_c_on_ha',
            pairedServerFingerprint: 'fp_server_c'
          }
        }
      }
      if (execHost === 'runtime:env_server_c') {
        if (method === 'status.get') {
          return { ok: true, result: { peerFingerprint: 'fp_server_c' } }
        }
        if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
          return {
            ok: true,
            result: {
              location: { kind: 'chat', sessionId: 'sess-c', worktreeId: 'wt-c' }
            }
          }
        }
        if (method === 'session.tabs.list') {
          return {
            ok: true,
            result: {
              tabs: [{ type: 'agent-session', id: 'tab-c', sessionId: 'sess-c', agent: 'claude' }]
            }
          }
        }
        if (method === 'session.tabs.activate') {
          return { ok: true, result: { worktree: 'wt-c', tabs: [] } }
        }
      }
      throw new Error(`unexpected rpc ${execHost} ${method}`)
    })

    const orcaHaClient = serverRouteRpcClient(mac.client, 'runtime:env_orca_ha')
    const outcome = await openMobileStructuredSessionWithRedirect({
      client: orcaHaClient,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_mac',
        executionHost: 'runtime:env_orca_ha',
        getAllClients: () => [{ hostId: 'host_mac', client: mac.client }]
      }
    })

    expect(outcome).toEqual({
      worktreeId: 'wt-c',
      paneKey: chatPaneKey('sess-c'),
      resolvedHost: { hostId: 'host_mac', executionHost: 'runtime:env_server_c' }
    })
  })

  it('enforces a single-hop guard when the redirected host redirects again', async () => {
    const orcaHa = createMockClient(async (method) => {
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: null,
            pairedServer: 'env_mac_on_ha',
            pairedServerFingerprint: 'fp_mac_studio'
          }
        }
      }
      throw new Error(`unexpected orca-ha method: ${method}`)
    })
    const mac = createMockClient(async (method) => {
      if (method === 'status.get') {
        return { ok: true, result: { peerFingerprint: 'fp_mac_studio' } }
      }
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: null,
            pairedServer: 'env_ha_on_mac',
            pairedServerFingerprint: 'fp_orca_ha'
          }
        }
      }
      throw new Error(`unexpected mac method: ${method}`)
    })

    const outcome = await openMobileStructuredSessionWithRedirect({
      client: orcaHa.client,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_orca_ha',
        getAllClients: () => [
          { hostId: 'host_orca_ha', client: orcaHa.client },
          { hostId: 'host_mac', client: mac.client }
        ]
      }
    })

    expect(outcome).toMatchObject({ failure: { reason: 'unknown' } })
    expect(
      orcaHa.sendRequest.mock.calls.filter(([method]) => method.startsWith('orchestration.party'))
    ).toHaveLength(1)
    expect(
      mac.sendRequest.mock.calls.filter(([method]) => method.startsWith('orchestration.party'))
    ).toHaveLength(1)
  })

  it('returns the group room directly when the first host resolves to a group member chat', async () => {
    const memberSessionId = 'bot-group-member-1'
    const mac = createMockClient(async (method) => {
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: { kind: 'chat', sessionId: memberSessionId, worktreeId: 'folder:bot-home' }
          }
        }
      }
      if (method === 'bots.groups.list') {
        return {
          ok: true,
          result: {
            groups: [
              {
                id: 'g-1',
                name: 'Room',
                hostId: 'local',
                revision: 1,
                folder: 'room',
                folderWorkspaceId: 'folder-1',
                createdAt: 1,
                members: [],
                threads: [
                  {
                    id: 't-1',
                    createdAt: 1,
                    members: [{ botId: 'b-1', sessionId: memberSessionId }]
                  }
                ],
                replyMode: { kind: 'all' }
              }
            ]
          }
        }
      }
      throw new Error(`unexpected mac method: ${method}`)
    })

    const outcome = await openMobileStructuredSessionWithRedirect({
      client: mac.client,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_mac',
        getAllClients: () => [{ hostId: 'host_mac', client: mac.client }]
      }
    })

    expect(outcome).toEqual({
      room: { kind: 'room', groupId: 'g-1', threadId: 't-1' }
    })
  })

  it('returns the group room with resolvedHost when a redirected host resolves to a group member chat', async () => {
    const memberSessionId = 'bot-group-member-2'
    const orcaHa = createMockClient(async (method) => {
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: null,
            pairedServer: 'env_mac_on_ha',
            pairedServerFingerprint: 'fp_mac_studio'
          }
        }
      }
      throw new Error(`unexpected orca-ha method: ${method}`)
    })
    const mac = createMockClient(async (method) => {
      if (method === 'status.get') {
        return { ok: true, result: { peerFingerprint: 'fp_mac_studio' } }
      }
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return {
          ok: true,
          result: {
            location: { kind: 'chat', sessionId: memberSessionId, worktreeId: 'folder:bot-home' }
          }
        }
      }
      if (method === 'bots.groups.list') {
        return {
          ok: true,
          result: {
            groups: [
              {
                id: 'g-2',
                name: 'Room 2',
                hostId: 'local',
                revision: 1,
                folder: 'room-2',
                folderWorkspaceId: 'folder-2',
                createdAt: 1,
                members: [{ botId: 'b-2', sessionId: memberSessionId }],
                replyMode: { kind: 'all' }
              }
            ]
          }
        }
      }
      throw new Error(`unexpected mac method: ${method}`)
    })

    const outcome = await openMobileStructuredSessionWithRedirect({
      client: orcaHa.client,
      source: DISPATCH_SOURCE,
      current: () => true,
      deadline: Date.now() + 10_000,
      hostContext: {
        hostId: 'host_orca_ha',
        getAllClients: () => [
          { hostId: 'host_orca_ha', client: orcaHa.client },
          { hostId: 'host_mac', client: mac.client }
        ]
      }
    })

    expect(outcome).toEqual({
      room: { kind: 'room', groupId: 'g-2', threadId: undefined },
      resolvedHost: { hostId: 'host_mac' }
    })
  })
})

describe('openBotItemWorker cross-host navigation', () => {
  it('resolves a remote worker link on a relayed bot item without showing an error toast', async () => {
    const mac = createMockClient(async (method, _params, options) => {
      const execHost = options?.envelope?.executionHost
      if (
        execHost === 'runtime:env_orca_ha' &&
        (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen')
      ) {
        return {
          ok: true,
          result: {
            location: null,
            pairedServer: 'env_mac_on_ha',
            pairedServerFingerprint: 'fp_mac_studio'
          }
        }
      }
      if (!execHost) {
        if (method === 'status.get') {
          return { ok: true, result: { peerFingerprint: 'fp_mac_studio' } }
        }
        if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
          return {
            ok: true,
            result: {
              location: { kind: 'chat', sessionId: 'sess-292', worktreeId: 'wt-auk' }
            }
          }
        }
        if (method === 'session.tabs.list') {
          return {
            ok: true,
            result: {
              tabs: [
                {
                  type: 'agent-session',
                  id: 'tab-292',
                  sessionId: 'sess-292',
                  agent: 'antigravity'
                }
              ]
            }
          }
        }
        if (method === 'session.tabs.activate') {
          return { ok: true, result: { worktree: 'wt-auk', tabs: [] } }
        }
      }
      throw new Error(`unexpected rpc ${execHost} ${method}`)
    })

    const orcaHaClient = serverRouteRpcClient(mac.client, 'runtime:env_orca_ha')
    const open = vi.fn<(target: MobileSessionRouteParams) => void>()
    const room = vi.fn<(room: MobileGroupRoomTarget, directHostId?: string) => void>()
    const showToast = vi.fn<(message: string) => void>()

    const worker: BotChatTreeWorker = {
      key: 'ctx_296824566cf6',
      title: 'Investigate & fix mobile running-task link error',
      state: 'running',
      startedAt: 1_000,
      dispatchId: 'ctx_296824566cf6',
      hostId: 'runtime:env_mac_on_ha',
      host: 'remote',
      // Even if a loaded entry had a stale worktreeId, remote workers must resolve via redirect.
      worktreeId: 'wt-stale',
      paneKey: 'chat:stale'
    }

    openBotItemWorker(worker, {
      client: orcaHaClient,
      hostId: 'host_mac',
      executionHost: 'runtime:env_orca_ha',
      getAllClients: () => [
        { hostId: 'host_mac', client: mac.client, pairedPeerFingerprint: 'fp_mac_studio' }
      ],
      loaded: [worker],
      open,
      room,
      current: () => true,
      showToast
    })

    await vi.waitFor(() => {
      expect(open).toHaveBeenCalledTimes(1)
    })
    expect(room).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
    expect(open).toHaveBeenCalledWith({
      hostId: 'host_mac',
      worktreeId: 'wt-auk',
      paneKey: chatPaneKey('sess-292')
    })
  })

  it('opens a worker terminal only on its recorded peer and drops a reply after the pairing changes', async () => {
    const home = createFakeRpcClient()
    home.sendRequest = async () => ({
      id: 'home',
      ok: true,
      result: {
        location: {
          kind: 'terminal',
          handle: 'worker',
          environmentId: 'alias',
          peerFingerprint: 'owner'
        }
      }
    })
    function open(replace: boolean) {
      let paired = createFakeRpcClient()
      paired.sendRequest = async (method) => {
        if (replace) {
          paired = createFakeRpcClient()
        }
        return {
          id: 'worker',
          ok: true,
          result:
            method === 'terminal.focus'
              ? { focus: { worktreeId: 'folder:/worker' } }
              : { tabs: [{ type: 'terminal', id: 'tab', terminal: 'worker', leafId: 'leaf' }] }
        }
      }
      return new Promise<MobileSessionRouteParams | null>((resolve) => {
        openBotItemWorker(
          { key: 'work', title: 'Work', state: 'running', startedAt: 0, dispatchId: 'work' },
          {
            client: home,
            hostId: 'home',
            getAllClients: () => [
              { hostId: 'alias', client: home, pairedPeerFingerprint: 'other' },
              { hostId: 'desktop', client: paired, pairedPeerFingerprint: 'owner' }
            ],
            current: () => true,
            loaded: [],
            open: resolve,
            room: () => resolve(null),
            showToast: () => resolve(null)
          }
        )
      })
    }
    expect(await open(false)).toEqual({
      hostId: 'desktop',
      worktreeId: 'folder:/worker',
      paneKey: 'tab:leaf'
    })
    expect(await open(true)).toBeNull()
  })
})
