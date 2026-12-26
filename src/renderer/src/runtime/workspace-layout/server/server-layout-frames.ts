// Capable paired main draws workspace layout from frames, with exactly one writer at a time.
// layout.remoteClient.v1 servers fan out from desktop main's single upstream stream, consume terminalHandle directly,
// scope layout.reportView by windowKey, and keep cached layouts read-only across transient disconnects without handBack().

import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'
import { lastVerifiedRuntimeStatus } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import { parseRelayedWslHostEnvironmentId } from '../../../../../shared/remote-runtime/relay/relayed-wsl-host-id'
import {
  relayedWslHostsSnapshot,
  subscribeRelayedWslHosts
} from '../../../../../shared/remote-runtime/relay/relayed-wsl-hosts'
import { LAYOUT_REOPEN_HELD_PANES_CAPABILITY } from '../../../../../shared/workspace-layout/published-layout/layout-intents-capability'
import { followServerHandles } from './server-handle-wait'
import { createServerLayoutFrameTranslator } from './server-layout-frame-ids'
import { createFrameFilter, routingInputs, sameValues } from './server-layout-frame-routing-inputs'
import {
  createPairedServerViewReport,
  createServerLayoutApplyRoute,
  createServerStreamReconciler,
  pairedDeviceIdOf,
  resyncReturnedServerWorkspaces,
  serverLayoutStreamEnvironments,
  syncPureClientMirrorGate,
  watchPairedServerOwnershipChanges,
  type ServerLayoutStreamHandle
} from './server-layout-stream-policy'
import {
  runtimeStatusSubscriptionsFor,
  subscribeStoreWithStatuses,
  type RuntimeStatuses
} from '@/store/slices/runtime-status/views/runtime-status-subscriptions'
import {
  forgetPublishedServerTabs,
  pruneDesktopCreatedServerTabs
} from '@/store/workspace-layout/frames/desktop-created-server-tabs'
import { serverFrameTabHolds } from '@/store/workspace-layout/frames/paired-desktop-browser-tabs'
import { serverHeldPanes, showServerLayoutHeldPanes } from './server-held-panes'
import { onServerControlConnected } from './server-layout-view-report'
import { openWorkspaceLayoutFrameSync } from '../frames/workspace-layout-frame-sync'
import { provideServerLayoutApplyRoutes } from './server-layout-apply-routes'
import { createPureClientFreezeController } from './pure-client-freeze-controller'
import { createServerEditorHandover } from './server-layout-editor-handover'
import { applyPendingBrowserActivity } from '../../web-session-tabs-sync/frame-drawn/frame-drawn-browser-activity'
import { mirroredRuntimeEnvironmentIdForWorkspace } from '../../web-session-tabs-sync/workspace-selection/mirrored-workspace-owner'
import { createMovedChatRebinder, keptChatIds } from './server-layout-moved-chats'
import { createOrphanedDesktopOnlyTabPruner } from './prune-orphaned-desktop-only-tabs'
import {
  isFrameDrawnServerWorkspace,
  setFrameDrawnServerWorkspaces,
  setPureClientServerEnvironment
} from '../../web-session-tabs-sync/frame-drawn/frame-drawn-server-workspace-set'

type FramesStore = {
  getState: () => AppState
  setState: (patch: Partial<AppState>) => void
  subscribe: (listener: (state: AppState, previous: AppState) => void) => () => void
}

function openServerFrames(
  store: FramesStore,
  environmentId: string,
  /** A replaced stream's workspaces: this one hands them back if it never takes them over. */
  inherited: ReadonlySet<string>,
  onRefused: () => void
): ServerLayoutStreamHandle {
  const translator = createServerLayoutFrameTranslator(environmentId, Date.now, () =>
    keptChatIds(store.getState())
  )
  const draws = (state: AppState) => (key: string) =>
    mirroredRuntimeEnvironmentIdForWorkspace(state, key) === environmentId
  const owns = (key: string): boolean => draws(store.getState())(key)
  let gated = inherited
  /** From the stream's snapshot until it stops: only then do its frames draw. */
  let live = false
  const orphanPruner = createOrphanedDesktopOnlyTabPruner({
    environmentId,
    getState: () => store.getState(),
    isGated: (key) => gated.has(key),
    serverLayout: (key) => translator.serverLayout(key)
  })
  const pureFreeze = createPureClientFreezeController(environmentId, () => store.getState())
  /** Gates `keys`; a workspace leaving the gate that is still this server's returns to the mirror.
   *  `serverRemoved`: a live stream's frame took unlisted ones away, so they have nothing to return. */
  const gate = (keys: ReadonlySet<string>, serverRemoved = false, releasePure = false): void => {
    const listed = serverRemoved ? new Set(translator.keys()) : null
    const returned = [...gated].filter((k) => !keys.has(k) && owns(k) && (!listed || listed.has(k)))
    gated = keys
    setFrameDrawnServerWorkspaces(environmentId, keys)
    syncPureClientMirrorGate(environmentId, !releasePure && (live || serverRemoved))
    resyncReturnedServerWorkspaces(environmentId, returned)
  }
  const startHandover = () =>
    createServerEditorHandover({
      environmentId,
      getState: () => store.getState(),
      pairedDeviceId: () => pairedDeviceIdOf(store, environmentId),
      serverLayout: (key) => translator.serverLayout(key),
      onAnswered: () => admitNew()
    })
  /** Per connection: a workspace a refusal kept on the mirror tries again on the next one. */
  let handover = startHandover()
  let selectForFrame: ReturnType<typeof createFrameFilter> | undefined
  /** Gates the workspaces the stream holds that are this server's; returns the ones newly gated. */
  const regate = (serverRemoved = false, listed = translator.keys()): string[] => {
    selectForFrame ??= createFrameFilter(
      () => store.getState(),
      () => gated,
      owns,
      (key) => handover.admits(key)
    )
    const { keys, added } = selectForFrame(listed, serverRemoved)
    if (added.length > 0 || keys.size !== gated.size) {
      gate(keys, serverRemoved)
    } else if (live || serverRemoved) {
      syncPureClientMirrorGate(environmentId, true)
    }
    pureFreeze.settle(live, handover.hasPending())
    return added
  }
  const serverCapabilities = (): readonly string[] =>
    lastVerifiedRuntimeStatus(
      runtimeStatusSubscriptionsFor(store).readStatuses().get(environmentId)
    )?.capabilities ?? []
  const showHeld = (): void => {
    const panes =
      live && serverCapabilities().includes(LAYOUT_REOPEN_HELD_PANES_CAPABILITY)
        ? serverHeldPanes(gated, translator.serverLayout)
        : []
    showServerLayoutHeldPanes(environmentId, panes)
  }
  // Bound once the sync exists: a stream refused while opening hands back before then.
  let releaseShown = (): void => {}
  const handBack = (notifyMainUnfreeze = false): void => {
    live = false
    selectForFrame = undefined
    pureFreeze.unfreeze(notifyMainUnfreeze)
    handover.close()
    handover = startHandover()
    gate(new Set(), false, true)
    releaseShown()
    showHeld()
  }
  const viewReport = createPairedServerViewReport(environmentId, translator)
  /** The server may hold none of this window's reports: a new stream or control socket. */
  const reportCurrent = (): void => {
    if (live) {
      viewReport.update(store.getState(), gated)
    }
  }
  const stopControlWatch = onServerControlConnected(environmentId, () => {
    viewReport.reset()
    reportCurrent()
  })
  /** True while the sync writes a frame: a group it moves is the server's doing, not the user's. */
  let applyingFrames = false
  const frameStore: FramesStore = {
    getState: () => store.getState(),
    subscribe: (listener) => store.subscribe(listener),
    setState: (patch) => {
      const previous = applyingFrames
      applyingFrames = true
      try {
        store.setState(patch)
        if (patch.browserPagesByWorkspace || patch.browserTabsByWorktree) {
          applyPendingBrowserActivity(store.getState(), environmentId, gated)
        }
      } finally {
        applyingFrames = previous
      }
    }
  }

  const handleWaitTimer = followServerHandles(translator, (frame) => sync.receive(frame))
  // Orca Web has no local main (windowKey is absent on its paired server), and desktop main's
  // remoteServerLayouts tracks only directly-paired servers, so both subscribe to the host directly.
  const direct =
    isPairedWebClientWindow() || parseRelayedWslHostEnvironmentId(environmentId) !== null
  const sync = openWorkspaceLayoutFrameSync(frameStore, {
    target: direct ? { kind: 'environment', environmentId } : { kind: 'local' },
    positionKey: environmentId,
    ...(direct ? {} : { subscribeParams: { environmentId } }),
    owns: () => owns,
    // Only gated workspaces: a handed-back one is the mirror's, whatever the frozen frames still hold.
    draws: (state) => {
      const ours = draws(state)
      return (key) => gated.has(key) && ours(key)
    },
    heldTabs: serverFrameTabHolds(environmentId, store.getState, translator),
    translate: (frame) => {
      const translated = translator.translate(frame)
      // A tab this desktop created that the server now lists is the server's from here on.
      const listed = translator.keys()
      forgetPublishedServerTabs(listed, (key) => translator.serverLayout(key)?.tabs)
      // Before the frame shows: the mirror must not write a workspace the frames now draw. Read
      // `live` first: a replacement stream's first snapshot may omit an inherited workspace, which
      // returns to the mirror.
      const wasLive = live
      live ||= frame.type === 'snapshot'
      regate(wasLive, listed)
      orphanPruner.onFrame(frame)
      if (frame.type === 'snapshot') {
        viewReport.reset()
        // Two microtasks outlive queued flush; an unchanged snapshot otherwise never resends the view.
        queueMicrotask(() => queueMicrotask(reportCurrent))
      }
      showHeld()
      handleWaitTimer.schedule()
      return translated
    },
    onFlushed: (keys) => {
      pureFreeze.onFrameDrawn(keys)
      orphanPruner.prune(keys)
      translator.markHydrated(keys)
    },
    arrivingFiles: translator.arrivingFiles,
    onStatus: (status) => {
      // Pure-client servers never handBack() on transient disconnects; only refusal or downgrade/removal exits.
      if (status.state === 'refused') {
        handBack(true)
        onRefused()
      }
    }
  })
  /** Gates, then draws, workspaces that may gate only now. */
  function admitNew(): void {
    const added = live ? regate() : []
    showHeld()
    if (added.length > 0) {
      // The mirror may have drawn them meanwhile.
      sync.redraw(added)
    }
  }
  // Late pairing can establish ownership after snapshot; gate then redraw when routing arrives.
  let routing: unknown[] = []
  const rebindMovedChats = createMovedChatRebinder(translator, store.getState().wslMovedProjects)
  const stopRouting = subscribeStoreWithStatuses(store, (state, _previous, statuses) => {
    if (live) {
      viewReport.update(state, gated, applyingFrames)
      pureFreeze.onStoreChange(state, live)
    }
    // A workspace a route-less restored file holds asks again when that file closes or moves.
    const next = [
      ...routingInputs(state, statuses),
      handover.waitsOnFiles() ? state.openFiles : null
    ]
    if (!sameValues(next, routing)) {
      routing = next
      admitNew()
      rebindMovedChats(state.wslMovedProjects, sync.receive)
    }
  })
  const stopOwnershipWatch = watchPairedServerOwnershipChanges(environmentId, () => {
    admitNew()
    reportCurrent()
  })
  // Layout intents for a workspace these frames draw go to this server's main.
  const stopRoutes = provideServerLayoutApplyRoutes(environmentId, (worktreeId) =>
    live && gated.has(worktreeId)
      ? createServerLayoutApplyRoute({
          environmentId,
          worktreeId,
          translator,
          redraw: () => sync.redraw([worktreeId]),
          capabilities: serverCapabilities()
        })
      : null
  )
  releaseShown = sync.release
  sync.start()
  return {
    gated: () => gated,
    close: (returnWorkspaces) => {
      orphanPruner.close()
      handleWaitTimer.stop()
      pureFreeze.close(returnWorkspaces)
      handover.close()
      stopRoutes()
      stopOwnershipWatch()
      stopRouting()
      stopControlWatch()
      viewReport.close()
      sync.close()
      selectForFrame = undefined
      if (returnWorkspaces) {
        handBack()
      } else {
        setPureClientServerEnvironment(environmentId, null)
        showServerLayoutHeldPanes(environmentId, [])
      }
      // handBack started a fresh one, which a closed stream never uses.
      handover.close()
    }
  }
}

/** Opens one stream per reachable server advertising the capability; reopens on a new runtime or
 *  pairing, and closes when the server is removed or stops advertising it. */
export function installServerLayoutFrames(store: FramesStore): () => void {
  // Before any frame: a held tab the restored session no longer has must not come back.
  pruneDesktopCreatedServerTabs(store.getState())
  const readStatuses = () => runtimeStatusSubscriptionsFor(store).readStatuses()
  const streams = createServerStreamReconciler(
    readStatuses,
    (environmentId, inherited, onRefused) =>
      openServerFrames(store, environmentId, inherited, onRefused)
  )
  let inputs: unknown[] = []
  const reconcile = (state: AppState, statuses: RuntimeStatuses): void => {
    const relayed = relayedWslHostsSnapshot()
    const next = [state.runtimeEnvironments, statuses, relayed]
    if (!sameValues(next, inputs)) {
      inputs = next
      const envs = serverLayoutStreamEnvironments(state.runtimeEnvironments, relayed)
      streams.reconcile(envs, statuses)
    }
  }
  reconcile(store.getState(), readStatuses())
  const stopStore = subscribeStoreWithStatuses(store, (s, _p, st) => reconcile(s, st))
  const stopRelayed = subscribeRelayedWslHosts(() => reconcile(store.getState(), readStatuses()))
  return () => {
    stopRelayed()
    stopStore()
    streams.closeAll()
  }
}

let installed: (() => void) | null = null

/** After restore: each capable paired server's workspaces draw from its stream from now on. */
export function showServerLayoutFrames(): void {
  // Kept for the document's life: a re-run boot reuses the streams already open.
  installed ??= installServerLayoutFrames(useAppStore)
  if (import.meta.env.MODE === 'e2e') {
    window.__isFrameDrawnServerWorkspaceE2E = isFrameDrawnServerWorkspace
  }
}
