import { describe, expect, it } from 'vitest'
import { getBotWorkerWorktrees } from '../workspaces/bot-homes'
import { createBotWorkerDedupe } from './bot-worker-route-dedupe'
import { buildBotSidebarTree } from '../sidebar/bot-sidebar-tree'
import type { BotChatTreeChat } from '../chat-tree/bot-chat-tree'
import type { FolderWorkspace } from '../../folder-workspaces/folder-workspace-types'
import { getFolderWorkspaceHostIdentity } from '../../folder-workspaces/folder-workspace-worktree'
import { getWorktreeHostIdentity } from '../../worktree/host-qualified-identity'
import type { Worktree, WorkspaceBotOwner } from '../../worktree/types'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../execution-host/execution-host'
import { toRelayedWslHostEnvironmentId } from '../../remote-runtime/relay/relayed-wsl-host-id'

const INST = 'inst-alpha'
const NOVA_ID = 'agent-nova'

function makeFolder(id: string, botOwner?: WorkspaceBotOwner): FolderWorkspace {
  return {
    id,
    projectGroupId: 'pg-1',
    name: id,
    folderPath: `/folders/${id}`,
    connectionId: null,
    executionHostId: 'local',
    linkedTask: null,
    comment: '',
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 100,
    createdAt: 100,
    updatedAt: 100,
    ...(botOwner ? { botOwner } : {})
  }
}

function makeWorktree(id: string, extra: Partial<Worktree> = {}): Worktree {
  return {
    id,
    repoId: 'repo-1',
    hostId: 'local',
    path: id.split('::')[1] ?? `/work/${id}`,
    head: 'abc',
    branch: 'refs/heads/feat',
    isBare: false,
    isMainWorktree: false,
    displayName: id,
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 100,
    ...extra
  }
}

describe('getBotWorkerWorktrees dual-route deduplication (direct + relayed paired servers)', () => {
  const STUDIO_INST = 'inst-fusion-studio'
  const HA_INST = 'inst-fusion-orca'
  const ENV_STUDIO = 'env-studio'
  const ENV_HA = 'env-ha'
  const ENV_RELAYED_STUDIO = toRelayedWslHostEnvironmentId({
    pairedEnvironmentId: ENV_HA,
    hostEnvironmentId: ENV_STUDIO
  })
  const DIRECT_STUDIO_HOST = toRuntimeExecutionHostId(ENV_STUDIO)
  const RELAYED_STUDIO_HOST = toRuntimeExecutionHostId(ENV_RELAYED_STUDIO)

  it('collapses duplicate direct + relayed workers under a paired-server bot Home Chat, preferring the direct route', () => {
    const homeStudio: FolderWorkspace = {
      ...makeFolder('fw-central-command'),
      executionHostId: DIRECT_STUDIO_HOST
    }
    const ownerStamp: WorkspaceBotOwner = {
      installationId: STUDIO_INST,
      botId: 'central-command',
      how: 'created'
    }
    const storageDirect = makeWorktree('repo::storage-explainer', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const storageRelayed = makeWorktree('repo::storage-explainer', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })
    const wentletrapDirect = makeWorktree('repo::wentletrap', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const wentletrapRelayed = makeWorktree('repo::wentletrap', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })

    const homeIdentity = getFolderWorkspaceHostIdentity(homeStudio)
    const childrenByParent = new Map<string, Worktree[]>([
      [homeIdentity, [storageDirect, wentletrapDirect]]
    ])
    const dedupe = createBotWorkerDedupe({
      installationByStoreKey: new Map([
        [ENV_STUDIO, STUDIO_INST],
        [ENV_RELAYED_STUDIO, STUDIO_INST]
      ]),
      liveEnvironmentIds: new Set([ENV_STUDIO, ENV_RELAYED_STUDIO]),
      preferredHostId: DIRECT_STUDIO_HOST
    })

    const tree = getBotWorkerWorktrees(
      homeStudio,
      childrenByParent,
      {
        rows: [storageDirect, storageRelayed, wentletrapDirect, wentletrapRelayed],
        owner: {
          botId: 'central-command',
          hostId: DIRECT_STUDIO_HOST,
          installationId: STUDIO_INST
        }
      },
      dedupe
    )

    expect(tree.childWorktrees.map((w) => [w.id, w.hostId])).toEqual([
      ['repo::storage-explainer', DIRECT_STUDIO_HOST],
      ['repo::wentletrap', DIRECT_STUDIO_HOST]
    ])

    const homeChat: BotChatTreeChat = {
      chatId: 'chat-home',
      origin: 'home',
      title: 'Home Chat',
      lastActiveAt: 100,
      live: 'idle',
      unread: false,
      closed: false,
      running: [],
      runningTotal: 0,
      finished: [],
      finishedTotal: 0,
      failedTotal: 0
    }
    const sidebar = buildBotSidebarTree({
      chats: [homeChat],
      workspaces: tree.childWorktrees,
      workspaceChats: {},
      botHostId: DIRECT_STUDIO_HOST,
      foldOf: () => 'open',
      stepsOf: () => 0,
      activeLineId: null
    })
    expect(sidebar.chats[0]?.lines.map((w) => [w.id, w.hostId])).toEqual([
      ['repo::storage-explainer', DIRECT_STUDIO_HOST],
      ['repo::wentletrap', DIRECT_STUDIO_HOST]
    ])
  })

  it('deduplicates cross-host workers present in both home lineage and stampedRows across direct and relayed routes', () => {
    const homeLocal = makeFolder('fw-local-bot')
    const ownerStamp: WorkspaceBotOwner = {
      installationId: INST,
      botId: NOVA_ID,
      how: 'created'
    }
    const phase1cRelayed = makeWorktree('repo::phase-1c', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })
    const phase1cDirect = makeWorktree('repo::phase-1c', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const phase1bDirect = makeWorktree('repo::phase-1b', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const phase1bRelayed = makeWorktree('repo::phase-1b', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })

    const homeIdentity = getFolderWorkspaceHostIdentity(homeLocal)
    // Even if the relayed copy appears first in childrenByParent, the live direct route wins.
    const childrenByParent = new Map<string, Worktree[]>([
      [homeIdentity, [phase1cRelayed, phase1cDirect, phase1bDirect, phase1bRelayed]]
    ])
    const dedupe = createBotWorkerDedupe({
      installationByStoreKey: new Map([
        ['', INST],
        [ENV_STUDIO, STUDIO_INST],
        [ENV_RELAYED_STUDIO, STUDIO_INST]
      ]),
      liveEnvironmentIds: new Set([ENV_STUDIO, ENV_RELAYED_STUDIO]),
      preferredHostId: LOCAL_EXECUTION_HOST_ID
    })

    const tree = getBotWorkerWorktrees(
      homeLocal,
      childrenByParent,
      {
        rows: [phase1cRelayed, phase1cDirect, phase1bDirect, phase1bRelayed],
        owner: { botId: NOVA_ID, hostId: LOCAL_EXECUTION_HOST_ID, installationId: INST }
      },
      dedupe
    )

    expect(tree.childWorktrees.map((w) => [w.id, w.hostId])).toEqual([
      ['repo::phase-1b', DIRECT_STUDIO_HOST],
      ['repo::phase-1c', DIRECT_STUDIO_HOST]
    ])
  })

  it('falls back to the live relayed route when the direct pairing is offline', () => {
    const homeLocal = makeFolder('fw-local-bot')
    const ownerStamp: WorkspaceBotOwner = {
      installationId: INST,
      botId: NOVA_ID,
      how: 'created'
    }
    const directRow = makeWorktree('repo::phase-1a', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const relayedRow = makeWorktree('repo::phase-1a', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })

    const dedupe = createBotWorkerDedupe({
      installationByStoreKey: new Map([
        ['', INST],
        [ENV_STUDIO, STUDIO_INST],
        [ENV_RELAYED_STUDIO, STUDIO_INST]
      ]),
      liveEnvironmentIds: new Set([ENV_RELAYED_STUDIO]),
      preferredHostId: LOCAL_EXECUTION_HOST_ID
    })

    const tree = getBotWorkerWorktrees(
      homeLocal,
      new Map(),
      {
        rows: [directRow, relayedRow],
        owner: { botId: NOVA_ID, hostId: LOCAL_EXECUTION_HOST_ID, installationId: INST }
      },
      dedupe
    )

    expect(tree.childWorktrees.map((w) => [w.id, w.hostId])).toEqual([
      ['repo::phase-1a', RELAYED_STUDIO_HOST]
    ])
  })

  it('keeps nested sub-workers under their winning parent without promoting relayed duplicates to roots', () => {
    const homeStudio: FolderWorkspace = {
      ...makeFolder('fw-central-command'),
      executionHostId: DIRECT_STUDIO_HOST
    }
    const ownerStamp: WorkspaceBotOwner = {
      installationId: STUDIO_INST,
      botId: 'central-command',
      how: 'created'
    }
    const parentDirect = makeWorktree('repo::parent', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const parentRelayed = makeWorktree('repo::parent', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })
    const childDirect = makeWorktree('repo::child', {
      hostId: DIRECT_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_STUDIO,
      botOwner: ownerStamp
    })
    const childRelayed = makeWorktree('repo::child', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })

    const childrenByParent = new Map<string, Worktree[]>([
      [getWorktreeHostIdentity(parentDirect), [childDirect]],
      [getWorktreeHostIdentity(parentRelayed), [childRelayed]]
    ])
    const dedupe = createBotWorkerDedupe({
      installationByStoreKey: new Map([
        [ENV_STUDIO, STUDIO_INST],
        [ENV_RELAYED_STUDIO, STUDIO_INST]
      ]),
      liveEnvironmentIds: new Set([ENV_STUDIO, ENV_RELAYED_STUDIO]),
      preferredHostId: DIRECT_STUDIO_HOST
    })

    const tree = getBotWorkerWorktrees(
      homeStudio,
      childrenByParent,
      {
        rows: [parentDirect, parentRelayed, childDirect, childRelayed],
        owner: {
          botId: 'central-command',
          hostId: DIRECT_STUDIO_HOST,
          installationId: STUDIO_INST
        }
      },
      dedupe
    )

    expect(tree.childWorktrees.map((w) => [w.id, w.hostId])).toEqual([
      ['repo::parent', DIRECT_STUDIO_HOST]
    ])
    expect(
      tree.lineageChildrenByParentIdentity
        .get(getWorktreeHostIdentity(parentDirect))
        ?.map((w) => [w.id, w.hostId])
    ).toEqual([['repo::child', DIRECT_STUDIO_HOST]])
  })

  it('preserves workers with the same id on distinct servers and collapses a server reached via two relays', () => {
    const homeLocal = makeFolder('fw-local-bot')
    const ownerStamp: WorkspaceBotOwner = {
      installationId: INST,
      botId: NOVA_ID,
      how: 'created'
    }
    const envRelayedViaOther = toRelayedWslHostEnvironmentId({
      pairedEnvironmentId: 'env-other',
      hostEnvironmentId: ENV_STUDIO
    })
    const relayedViaOtherHost = toRuntimeExecutionHostId(envRelayedViaOther)
    const haHost = toRuntimeExecutionHostId(ENV_HA)

    const studioRelayA = makeWorktree('repo::shared-name', {
      hostId: RELAYED_STUDIO_HOST,
      runtimeOwnerEnvironmentId: ENV_RELAYED_STUDIO,
      botOwner: ownerStamp
    })
    const studioRelayB = makeWorktree('repo::shared-name', {
      hostId: relayedViaOtherHost,
      runtimeOwnerEnvironmentId: envRelayedViaOther,
      botOwner: ownerStamp
    })
    const distinctServerRow = makeWorktree('repo::shared-name', {
      hostId: haHost,
      runtimeOwnerEnvironmentId: ENV_HA,
      botOwner: ownerStamp
    })

    const dedupe = createBotWorkerDedupe({
      installationByStoreKey: new Map([
        ['', INST],
        [ENV_RELAYED_STUDIO, STUDIO_INST],
        [envRelayedViaOther, STUDIO_INST],
        [ENV_HA, HA_INST]
      ]),
      liveEnvironmentIds: new Set([ENV_RELAYED_STUDIO, envRelayedViaOther, ENV_HA]),
      preferredHostId: LOCAL_EXECUTION_HOST_ID
    })

    const tree = getBotWorkerWorktrees(
      homeLocal,
      new Map(),
      {
        rows: [studioRelayA, studioRelayB, distinctServerRow],
        owner: { botId: NOVA_ID, hostId: LOCAL_EXECUTION_HOST_ID, installationId: INST }
      },
      dedupe
    )

    expect(tree.childWorktrees.map((w) => [w.id, w.hostId])).toEqual([
      ['repo::shared-name', RELAYED_STUDIO_HOST],
      ['repo::shared-name', haHost]
    ])
  })
})
