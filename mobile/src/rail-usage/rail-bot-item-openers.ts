import { useEffect, useRef } from 'react'
import { chatPaneKey } from '../../../src/shared/agent-session/view/structured-agent-session-projection'
import type { BotChatTreeWorker } from '../../../src/shared/bots/chat-tree/bot-chat-tree'
import { LOCAL_EXECUTION_HOST_ID } from '../../../src/shared/execution-host/execution-host'
import { botGroupRouteHref } from '../bots/bot-group-room-host'
import { botHomeWorktreeId } from '../bots/core/host-bots-read'
import { openBotItemWorker } from '../bots/items/bot-item-worker-open'
import { useOpenBotHome } from '../bots/chats/use-open-bot-home'
import type { ToastContent } from '../components/feedback/toast-content'
import { useRouteHandoff } from '../navigation/route-handoff'
import { openMobileStructuredSession } from '../session/native-chat/agent-session/open-mobile-structured-session'
import { botCardChatOpener } from '../session/native-chat/transcript/bot-cards/mobile-bot-card-chat-open'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import { useOptionalRpcClientContext } from '../transport/connection/rpc-client-context-contract'
import type { RailBotTarget } from './rail-bot-targets'

/** Opens a bot's chat or linked worker from the rail Items sheet, closing the sheet first. */
export function useRailBotItemOpeners({
  onClose,
  showToast
}: {
  onClose: () => void
  showToast: (toast: string | ToastContent) => void
}) {
  const openMobileSession = useOpenMobileSession()
  const openBotHome = useOpenBotHome()
  const router = useRouteHandoff()
  const rpcClients = useOptionalRpcClientContext()
  const cancelRef = useRef<(() => void) | null>(null)
  useEffect(() => () => cancelRef.current?.(), [])

  const openChat = (target: RailBotTarget | undefined, chatId: string, home: boolean): void => {
    cancelRef.current?.()
    onClose()
    if (!target) {
      return
    }
    const place = { pairedHostId: target.pairedHostId, executionHost: target.executionHost }
    if (home) {
      let live = true
      cancelRef.current = () => {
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
      room: ({ groupId, threadId }: { groupId: string; threadId?: string }) => {
        onClose()
        router.push(botGroupRouteHref(target.pairedHostId, groupId, target.executionHost, threadId))
      },
      home: (bot, current) => openBotHome(place, bot, { current })
    })
    cancelRef.current = opener.cancel
    opener.open(target.bot, chatId)
  }

  const openWorker = (
    target: RailBotTarget | undefined,
    worker: BotChatTreeWorker,
    current: () => boolean
  ): void => {
    if (!target) {
      return
    }
    cancelRef.current?.()
    openBotItemWorker(worker, {
      hostId: target.pairedHostId,
      executionHost: target.executionHost,
      client: target.client,
      loaded: [],
      getAllClients: rpcClients?.getAllClients,
      open: (found) => {
        onClose()
        openMobileSession(found)
      },
      room: (room, directHostId) => {
        onClose()
        router.push(
          directHostId
            ? botGroupRouteHref(directHostId, room.groupId, undefined, room.threadId)
            : botGroupRouteHref(
                target.pairedHostId,
                room.groupId,
                target.executionHost,
                room.threadId
              )
        )
      },
      current,
      showToast
    })
  }

  return { openChat, openWorker }
}
