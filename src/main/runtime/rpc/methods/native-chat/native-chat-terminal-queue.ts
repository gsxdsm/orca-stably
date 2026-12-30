import { defineMethod } from '../../core'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import { NativeChatTerminalQueueRequest } from '../../../../../shared/native-chat/native-chat-terminal-queue'
import { openAgentSessionJournal } from '../../../../native-chat/agent-session-journal/store/journal-store-factory'
import { TerminalChatQueue } from '../../../../native-chat/terminal-chat-queue'
import { getStructuredAgentSessionHost } from '../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'

const queues = new WeakMap<OrcaRuntimeService, Map<string, Promise<TerminalChatQueue>>>()

async function terminalQueue(
  runtime: OrcaRuntimeService,
  terminal: string
): Promise<TerminalChatQueue> {
  runtime.parts.input.getHermesChatActivity(terminal)
  let owned = queues.get(runtime)
  if (!owned) {
    owned = new Map()
    queues.set(runtime, owned)
  }
  const existing = owned.get(terminal)
  if (existing) {
    return existing
  }
  const opening = (async () => {
    const leaf = await runtime.parts.queries.showTerminal(terminal)
    if (!leaf) {
      throw new Error('terminal_gone')
    }
    await runtime.parts.chatHost.ensureStructuredAgentSessionHost()
    const host = getStructuredAgentSessionHost()
    if (!host) {
      throw new Error('terminal_chat_queue_host_unavailable')
    }
    const journal = await openAgentSessionJournal({
      identity: {
        sessionId: `terminal-chat:${terminal}`,
        workspaceId: leaf.worktreeId,
        hostId: leaf.executionHostId ?? host.deps.claimKeyId,
        agent: 'hermes',
        providerHandle: null
      },
      database: host.deps.journalDatabase
    })
    const queue = new TerminalChatQueue(
      journal,
      () => runtime.parts.input.getHermesChatActivity(terminal),
      async (text) => {
        if (!runtime.parts.input.getHermesChatActivity(terminal).inputReady) {
          return false
        }
        let started = false
        try {
          const result = await runtime.parts.input.sendTerminalAgentPrompt(terminal, text, {
            inputKind: 'driving',
            requireWriteSettlement: true,
            beforeWrite: async () => {
              const activity = runtime.parts.input.getHermesChatActivity(terminal)
              if (
                (!started && !activity.inputReady) ||
                activity.state === 'working' ||
                activity.state === 'waiting'
              ) {
                throw new Error('terminal_chat_not_idle')
              }
              const screen = await runtime.parts.queries.readTerminal(terminal, {
                screen: true,
                limit: 1
              })
              if (screen.source !== 'screen' || (screen.draft ?? '') !== (started ? text : '')) {
                throw new Error('terminal_chat_draft_changed')
              }
              started = true
            }
          })
          if (!result.accepted && result.bytesWritten === 0) {
            return false
          }
          if (!result.accepted || result.writeSettlement?.outcome === 'unverifiable') {
            throw new Error('terminal_chat_delivery_unknown')
          }
          return true
        } catch (error) {
          if (!started) {
            return false
          }
          throw error
        }
      }
    )
    let timer: ReturnType<typeof setInterval> | undefined
    const wake = async () => {
      const pending = (await journal.queuedMessages.list().catch(() => [])).some(
        (card) => card.state === 'waiting' || card.state === 'returned'
      )
      if (!pending) {
        clearInterval(timer)
        timer = undefined
      }
      if (pending && !timer) {
        timer = setInterval(() => {
          void queue.drain().catch((error: unknown) => {
            if (
              error instanceof Error &&
              /terminal_(?:gone|exited|handle_stale|not_writable)/.test(error.message)
            ) {
              runtime.parts.events.subscriptions.cleanup(`nativeChatTerminalQueue:${terminal}`)
            }
          })
        }, 500)
        timer.unref()
      }
    }
    const unobserve = journal.observeCommits(() => void wake())
    void wake()
    runtime.parts.events.subscriptions.register(`nativeChatTerminalQueue:${terminal}`, () => {
      clearInterval(timer)
      unobserve()
      owned.delete(terminal)
      void journal.close()
    })
    return queue
  })()
  owned.set(terminal, opening)
  try {
    return await opening
  } catch (error) {
    owned.delete(terminal)
    throw error
  }
}

export const NATIVE_CHAT_TERMINAL_QUEUE_METHODS = [
  defineMethod({
    name: 'nativeChat.terminalQueue',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'execution-host', teammate: { class: 'scoped', hostWindow: 'none' } },
    params: NativeChatTerminalQueueRequest,
    handler: async ({ terminal, action }, { runtime }) => {
      const queue = await terminalQueue(runtime, terminal)
      if (action.type === 'enqueue') {
        await queue.enqueue(action.messageId, action.text)
      }
      if (action.type === 'delete') {
        await queue.cancel(action.messageIds)
      }
      if (action.type === 'edit') {
        await queue.journal.queuedMessages.hold({
          messageIds: [action.messageId],
          reason: 'editing'
        })
      }
      return queue.snapshot()
    }
  })
]
