import { useEffect, useRef } from 'react'
import { chatPaneKey } from '../../../src/shared/agent-session/view/structured-agent-session-projection'
import type { BotChatTreeWorker } from '../../../src/shared/bots/chat-tree/bot-chat-tree'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../src/shared/execution-host/execution-host'
import { botGroupRouteHref } from '../bots/bot-group-room-host'
import { botHomeWorktreeId } from '../bots/core/host-bots-read'
import { openBotItemWorker } from '../bots/items/bot-item-worker-open'
import { useOpenBotHome } from '../bots/chats/use-open-bot-home'
import { useRouteHandoff } from '../navigation/route-handoff'
import { openMobileStructuredSession } from '../session/native-chat/agent-session/open-mobile-structured-session'
import { botCardChatOpener } from '../session/native-chat/transcript/bot-cards/mobile-bot-card-chat-open'
import { useOpenMobileSession } from '../session/use-open-mobile-session'
import { useRpcClientContext } from '../transport/connection/client-context'
import type { RailBotTarget } from './rail-bot-targets'

/** Opens a bot's chat or linked worker from the rail Items sheet, closing the sheet first. */
export function useRailBotItemOpeners({
  onClose,
  showToast
}: {
  onClose: () => void
  showToast: (message: string) => void
}) {
  const openMobileSession = useOpenMobileSession()
  const openBotHome = useOpenBotHome()
  const router = useRouteHandoff()
  const rpcClients = useRpcClientContext()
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
      client: target.client,
      loaded: [],
      hostContext: {
        hostId: target.pairedHostId,
        ...(target.executionHost !== LOCAL_EXECUTION_HOST_ID
          ? { executionHost: target.executionHost }
          : {}),
        getAllClients: rpcClients.getAllClients
      },
      open: (found, resolvedHost) => {
        if (!found.worktreeId) {
          return
        }
        onClose()
        if (resolvedHost) {
          openMobileSession({
            hostId: resolvedHost.hostId,
            worktreeId: found.worktreeId,
            ...(found.paneKey ? { paneKey: found.paneKey } : {}),
            ...(resolvedHost.executionHost && resolvedHost.executionHost !== LOCAL_EXECUTION_HOST_ID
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
        { groupId, threadId }: { groupId: string; threadId?: string },
        resolvedHost?: { hostId: string; executionHost?: ExecutionHostId }
      ) => {
        onClose()
        router.push(
          botGroupRouteHref(
            resolvedHost?.hostId ?? target.pairedHostId,
            groupId,
            resolvedHost ? resolvedHost.executionHost : target.executionHost,
            threadId
          )
        )
      },
      current,
      showToast
    })
  }

  return { openChat, openWorker }
}
