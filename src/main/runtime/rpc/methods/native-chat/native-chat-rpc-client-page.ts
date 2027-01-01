import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import type { NativeChatTranscriptPage } from '../../../../../shared/native-chat/transcript/streaming/native-chat-transcript-frames'
import { resolveNativeChatTranscriptAgent } from '../../../../../shared/native-chat/native-chat-agent-support'
import type { RpcContext } from '../../core'
import { sanitizeNativeChatRpcMessage } from './native-chat-rpc-block-sanitize'
import {
  boundNativeChatRpcPageByBytes,
  windowNativeChatRpcMessages
} from './native-chat-rpc-page-bounds'
import { MOBILE_NATIVE_CHAT_MAX_WINDOW } from '../../../../../shared/rpc-contract/native-chat/native-chat-params'

// Default to a small transcript tail for fast paired-client paint; clients page older history, while local IPC stays virtualized.
export const MOBILE_NATIVE_CHAT_DEFAULT_WINDOW = 40

/** Window every RPC client by message count while keeping whole transcript rows and riding child rows. */
function windowTranscript(
  messages: readonly NativeChatMessage[],
  limit = MOBILE_NATIVE_CHAT_DEFAULT_WINDOW
): { messages: NativeChatMessage[]; dropped: boolean } {
  const window = Math.min(Math.max(limit, 1), MOBILE_NATIVE_CHAT_MAX_WINDOW)
  const own: NativeChatMessage[] = []
  const children: NativeChatMessage[] = []
  for (const message of messages) {
    if (message.agentId) {
      children.push(message)
    } else {
      own.push(message)
    }
  }
  const windowed = windowNativeChatRpcMessages(own, window)
  return {
    messages: children.length > 0 ? [...windowed.messages, ...children] : windowed.messages,
    dropped: windowed.dropped
  }
}

export function isDatabaseTranscript(agent: string | null | undefined): boolean {
  const source = resolveNativeChatTranscriptAgent(agent ?? undefined)
  return source === 'opencode' || source === 'hermes'
}

export function pageForClient(
  messages: readonly NativeChatMessage[],
  hasMore: boolean,
  beforeOffset: number,
  clientKind: RpcContext['clientKind'],
  limit = MOBILE_NATIVE_CHAT_DEFAULT_WINDOW,
  agent?: string | null,
  budget?: number
): NativeChatTranscriptPage {
  const isDatabase = isDatabaseTranscript(agent)
  const windowed = isDatabase ? { messages, dropped: false } : windowTranscript(messages, limit)
  const sanitized = windowed.messages.map((message) =>
    sanitizeNativeChatRpcMessage(message, clientKind)
  )
  const cursor = windowed.messages.find((message) => !message.agentId) ?? windowed.messages[0]
  const pageCursor = cursor?.transcriptOffset ?? cursor?.transcriptOrder
  const pageHasMore = hasMore || windowed.dropped
  const pageBeforeOffset = windowed.dropped && pageCursor !== undefined ? pageCursor : beforeOffset
  return budget === undefined
    ? { messages: sanitized, hasMore: pageHasMore, beforeOffset: pageBeforeOffset }
    : boundNativeChatRpcPageByBytes(sanitized, pageHasMore, pageBeforeOffset, budget)
}
