import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'expo-router'
import { chatPaneKey } from '../../../../src/shared/agent-session/view/structured-agent-session-projection'
import type { BotChatTreeWorker } from '../../../../src/shared/bots/chat-tree/bot-chat-tree'
import type { BotItem, BotItemStatus } from '../../../../src/shared/bots/items/bot-items'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId
} from '../../../../src/shared/execution-host/execution-host'
import { HostStatusGatesContext } from '../../components/host-connection/host-protocol-gates-context'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { MobileGroupRoomTarget } from '../../session/native-chat/agent-session/mobile-group-member-room'
import { openMobileStructuredSession } from '../../session/native-chat/agent-session/open-mobile-structured-session'
import { botCardChatOpener } from '../../session/native-chat/transcript/bot-cards/mobile-bot-card-chat-open'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import { useHostStatusGates } from '../../transport/connection/host-status-gates'
import { useRpcClientContext } from '../../transport/connection/client-context'
import { botGroupRouteHref } from '../bot-group-room-host'
import { botHomeWorktreeId } from '../core/host-bots-read'
import { countActiveBotItemWork } from '../items/bot-item-active-work'
import { openBotItemFile, type OpenBotItemFileOptions } from '../items/bot-item-file-open'
import { openBotItemWorker } from '../items/bot-item-worker-open'
import { itemChatTarget } from '../items/item-chat-target'
import { MobileBotItemPage } from '../items/MobileBotItemPage'
import { MobileBotItemSheets, type BotItemSheet } from '../items/MobileBotItemSheets'
import { useBotItemMoves } from '../items/use-bot-item-moves'
import { useOpenBotHome } from '../chats/use-open-bot-home'
import type { MobileBotTarget } from './all-mobile-bot-targets'

export type SelectedBotTaskItem = {
  target: MobileBotTarget
  uid: string
}

export function MobileBotTasksDetailHost({
  selected,
  allBotTargets,
  showMachineBadge,
  reads,
  hideBack = false,
  onBack,
  onItemMutated,
  onItemMovedAcrossHosts,
  showToast
}: {
  selected: SelectedBotTaskItem
  allBotTargets: readonly MobileBotTarget[]
  showMachineBadge: boolean
  reads: number
  hideBack?: boolean
  onBack: () => void
  onItemMutated: () => void
  onItemMovedAcrossHosts: (createdItem: BotItem, target: MobileBotTarget) => void
  showToast: (message: string) => void
}): React.JSX.Element {
  const { target, uid } = selected
  const [sheet, setSheet] = useState<BotItemSheet | null>(null)
  const [, setBoxHeight] = useState(0)
  const t = useMobileTranslation()
  const router = useRouter()
  const openMobileSession = useOpenMobileSession()
  const openBotHome = useOpenBotHome()
  const rpcClients = useRpcClientContext()
  const cancelOpenRef = useRef<(() => void) | null>(null)
  useEffect(() => () => cancelOpenRef.current?.(), [])

  const gates = useHostStatusGates({
    hostId: target.pairedHostId,
    client: target.client,
    connState: target.online ? 'connected' : 'disconnected'
  })

  const pushRoom = useCallback(
    ({ groupId, threadId }: MobileGroupRoomTarget) =>
      router.push(botGroupRouteHref(target.pairedHostId, groupId, target.executionHost, threadId)),
    [router, target.pairedHostId, target.executionHost]
  )

  const openChat = useCallback(
    (item: BotItem, chatId?: string) => {
      cancelOpenRef.current?.()
      const chatTarget = itemChatTarget(item, chatId)
      const place = { pairedHostId: target.pairedHostId, executionHost: target.executionHost }
      if (chatTarget.home || !chatTarget.chatId) {
        let live = true
        cancelOpenRef.current = () => {
          live = false
        }
        openBotHome(place, target.bot, { current: () => live })
        return
      }
      const opener = botCardChatOpener({
        ready: async (bot, id, current) =>
          target.client
            ? openMobileStructuredSession({
                client: target.client,
                current,
                source: {
                  kind: 'history',
                  structuredSession: { sessionId: id, workspaceId: botHomeWorktreeId(bot) }
                }
              })
            : { kind: 'superseded' },
        show: (bot, id, opened) =>
          openMobileSession({
            hostId: target.pairedHostId,
            worktreeId: opened.worktreeId,
            paneKey: chatPaneKey(id),
            name: bot.name,
            ...(target.executionHost === LOCAL_EXECUTION_HOST_ID
              ? {}
              : { executionHost: target.executionHost })
          }),
        room: pushRoom,
        home: (bot, current) => openBotHome(place, bot, { current })
      })
      cancelOpenRef.current = opener.cancel
      opener.open(target.bot, chatTarget.chatId)
    },
    [target, openBotHome, openMobileSession, pushRoom]
  )

  const openWorker = useCallback(
    (worker: BotChatTreeWorker) => {
      cancelOpenRef.current?.()
      let live = true
      cancelOpenRef.current = () => {
        live = false
      }
      const workerDeps = {
        client: target.client,
        loaded: [] as readonly BotChatTreeWorker[],
        hostContext: {
          hostId: target.pairedHostId,
          ...(target.executionHost !== LOCAL_EXECUTION_HOST_ID
            ? { executionHost: target.executionHost }
            : {}),
          getAllClients: rpcClients.getAllClients
        },
        open: (
          found: BotChatTreeWorker,
          resolvedHost?: { hostId: string; executionHost?: typeof target.executionHost }
        ) => {
          if (!found.worktreeId) {
            return
          }
          if (resolvedHost) {
            openMobileSession({
              hostId: resolvedHost.hostId,
              worktreeId: found.worktreeId,
              ...(found.paneKey ? { paneKey: found.paneKey } : {}),
              ...(resolvedHost.executionHost &&
              resolvedHost.executionHost !== LOCAL_EXECUTION_HOST_ID
                ? { executionHost: resolvedHost.executionHost }
                : {})
            })
            return
          }
          const workerHost = parseExecutionHostId(found.hostId)
          const executionHost =
            workerHost?.kind === 'runtime' && target.executionHost === LOCAL_EXECUTION_HOST_ID
              ? workerHost.id
              : target.executionHost
          openMobileSession({
            hostId: target.pairedHostId,
            worktreeId: found.worktreeId,
            ...(found.paneKey ? { paneKey: found.paneKey } : {}),
            ...(executionHost !== LOCAL_EXECUTION_HOST_ID ? { executionHost } : {})
          })
        },
        room: (
          { groupId, threadId }: MobileGroupRoomTarget,
          resolvedHost?: { hostId: string; executionHost?: typeof target.executionHost }
        ) =>
          router.push(
            botGroupRouteHref(
              resolvedHost?.hostId ?? target.pairedHostId,
              groupId,
              resolvedHost?.executionHost ?? target.executionHost,
              threadId
            )
          ),
        current: () => live,
        showToast
      }
      openBotItemWorker(worker, workerDeps)
    },
    [target, openMobileSession, router, rpcClients.getAllClients, showToast]
  )

  const openFile = useCallback(
    (path: string, options?: OpenBotItemFileOptions) => {
      let live = true
      cancelOpenRef.current?.()
      cancelOpenRef.current = () => {
        live = false
      }
      openBotItemFile({
        path,
        client: target.client,
        hostId: target.pairedHostId,
        executionHost: target.executionHost,
        worktreeId: botHomeWorktreeId(target.bot),
        current: () => live,
        router,
        t,
        toast: showToast,
        shareViewer: target.bot.shareViewer,
        ...options
      })
    },
    [target, router, showToast, t]
  )

  return (
    <HostStatusGatesContext.Provider value={gates}>
      <TargetDetailInner
        target={target}
        uid={uid}
        allBotTargets={allBotTargets}
        showMachineBadge={showMachineBadge}
        reads={reads}
        hideBack={hideBack}
        sheet={sheet}
        setSheet={setSheet}
        onBack={onBack}
        onOpenChat={openChat}
        onOpenWorker={openWorker}
        onOpenFile={openFile}
        onCommentBoxHeight={setBoxHeight}
        onItemMutated={onItemMutated}
        onItemMovedAcrossHosts={onItemMovedAcrossHosts}
        showToast={showToast}
      />
    </HostStatusGatesContext.Provider>
  )
}

function TargetDetailInner({
  target,
  uid,
  allBotTargets,
  showMachineBadge,
  reads,
  hideBack,
  sheet,
  setSheet,
  onBack,
  onOpenChat,
  onOpenWorker,
  onOpenFile,
  onCommentBoxHeight,
  onItemMutated,
  onItemMovedAcrossHosts,
  showToast
}: {
  target: MobileBotTarget
  uid: string
  allBotTargets: readonly MobileBotTarget[]
  showMachineBadge: boolean
  reads: number
  hideBack: boolean
  sheet: BotItemSheet | null
  setSheet: (next: BotItemSheet | null) => void
  onBack: () => void
  onOpenChat: (item: BotItem, chatId?: string) => void
  onOpenWorker: (worker: BotChatTreeWorker) => void
  onOpenFile: (path: string, options?: OpenBotItemFileOptions) => void
  onCommentBoxHeight: (height: number) => void
  onItemMutated: () => void
  onItemMovedAcrossHosts: (createdItem: BotItem, target: MobileBotTarget) => void
  showToast: (message: string) => void
}): React.JSX.Element {
  const moves = useBotItemMoves({
    client: target.client,
    hostName: target.hostName,
    showToast
  })
  const handleQuickMove = (item: BotItem, to: BotItemStatus) => {
    if ((to === 'done' || to === 'canceled') && countActiveBotItemWork(item).total > 0) {
      setSheet({ kind: 'confirm-close', items: [item], to })
      return
    }
    void moves.move([item], to).then((ok) => {
      if (ok) {
        onItemMutated()
      }
    })
  }
  return (
    <>
      <MobileBotItemPage
        client={target.client}
        hostKey={target.hostKey}
        hostId={target.pairedHostId}
        executionHost={target.executionHost}
        bot={target.bot}
        uid={uid}
        reads={reads}
        online={target.online}
        hostName={target.hostName}
        hideBack={hideBack}
        onBack={onBack}
        onQuickMove={handleQuickMove}
        setSheet={setSheet}
        onOpenChat={onOpenChat}
        onOpenWorker={onOpenWorker}
        onOpenFile={onOpenFile}
        onCommentBoxHeight={onCommentBoxHeight}
        stepper={null}
        showToast={showToast}
        showMachineBadge={showMachineBadge}
        allBotTargets={allBotTargets}
        onItemMutated={onItemMutated}
        onItemMovedAcrossHosts={onItemMovedAcrossHosts}
      />
      <MobileBotItemSheets
        sheet={sheet}
        setSheet={setSheet}
        online={target.online}
        hostName={target.hostName}
        onSelect={null}
        onOpenChat={(item) => onOpenChat(item)}
        move={async (moved, to, reason) => {
          const ok = await moves.move(moved, to, reason)
          if (ok) {
            onItemMutated()
          }
          return ok
        }}
        snooze={async (snoozed, until) => {
          const ok = await moves.snooze(snoozed, until)
          if (ok) {
            onItemMutated()
          }
          return ok
        }}
      />
    </>
  )
}
