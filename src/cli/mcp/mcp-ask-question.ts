// Lightweight stdio MCP server for `orca mcp ask-question`: exposes `ask_question` and bridges it
// to MCP `elicitation/create` so ACP agents without a native question tool (e.g. Goose) can show
// Orca's interactive multiple-choice question card. Uses only Node built-ins so it runs anywhere
// the packaged Orca CLI runs (Electron dev, packaged macOS/Windows apps, and Linux orcad).
import { createInterface } from 'node:readline'
import {
  ASK_QUESTION_TOOL_DEFINITION,
  ASK_QUESTION_TOOL_NAME,
  buildElicitationRequestFromAskQuestion,
  formatElicitationResultForAskQuestion,
  isRecord,
  type BuiltElicitationForm
} from '../../shared/mcp-servers/mcp-ask-question-schema.js'

export {
  ASK_QUESTION_TOOL_DEFINITION,
  ASK_QUESTION_TOOL_NAME,
  buildElicitationRequestFromAskQuestion,
  formatElicitationResultForAskQuestion
} from '../../shared/mcp-servers/mcp-ask-question-schema.js'

const PROTOCOL_VERSION = '2025-11-25'

type JsonRpcMessage = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: unknown
  result?: unknown
  error?: { code?: number; message?: string; data?: unknown }
}

type PendingClientRequest = {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
}

export function createMcpAskQuestionServer(io: {
  input: NodeJS.ReadableStream
  output: NodeJS.WritableStream
}): { closed: Promise<void> } {
  const pendingClientRequests = new Map<number, PendingClientRequest>()
  let nextRequestId = 1

  const send = (message: Record<string, unknown>): void => {
    io.output.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  }

  const sendClientRequest = (method: string, params: unknown): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = nextRequestId++
      pendingClientRequests.set(id, { resolve, reject })
      send({ id, method, params })
    })

  const handleToolCall = async (id: string | number, params: unknown): Promise<void> => {
    const name = isRecord(params) ? params.name : undefined
    const args = isRecord(params) ? params.arguments : undefined
    if (name !== ASK_QUESTION_TOOL_NAME) {
      send({
        id,
        error: { code: -32602, message: `Unknown tool: ${String(name)}` }
      })
      return
    }
    let form: BuiltElicitationForm
    try {
      form = buildElicitationRequestFromAskQuestion(args)
    } catch (error) {
      send({
        id,
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : String(error)
            }
          ]
        }
      })
      return
    }

    try {
      const elicitationResult = await sendClientRequest('elicitation/create', {
        mode: 'form',
        message: form.message,
        requestedSchema: form.requestedSchema
      })
      const formatted = formatElicitationResultForAskQuestion(elicitationResult, form.fields)
      send({
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(formatted) }]
        }
      })
    } catch (error) {
      send({
        id,
        result: {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Could not present interactive question card: ${
                error instanceof Error ? error.message : String(error)
              }`
            }
          ]
        }
      })
    }
  }

  const handleMessage = (rawLine: string): void => {
    const trimmed = rawLine.trim()
    if (trimmed.length === 0) {
      return
    }
    let message: JsonRpcMessage
    try {
      message = JSON.parse(trimmed) as JsonRpcMessage
    } catch {
      return
    }

    // Response to a server->client request (e.g. `elicitation/create`).
    if (message.method === undefined && typeof message.id === 'number') {
      const pending = pendingClientRequests.get(message.id)
      if (!pending) {
        return
      }
      pendingClientRequests.delete(message.id)
      if (message.error) {
        pending.reject(new Error(message.error.message ?? 'MCP client request failed'))
      } else {
        pending.resolve(message.result)
      }
      return
    }

    // Ignore notifications (no id).
    if (message.id === undefined || message.id === null) {
      return
    }

    const id = message.id
    switch (message.method) {
      case 'initialize': {
        const clientVersion =
          isRecord(message.params) && typeof message.params.protocolVersion === 'string'
            ? message.params.protocolVersion
            : PROTOCOL_VERSION
        send({
          id,
          result: {
            protocolVersion: clientVersion,
            capabilities: { tools: {} },
            serverInfo: { name: 'orca-ask-question', version: '1.0.0' }
          }
        })
        return
      }
      case 'ping': {
        send({ id, result: {} })
        return
      }
      case 'tools/list': {
        send({ id, result: { tools: [ASK_QUESTION_TOOL_DEFINITION] } })
        return
      }
      case 'tools/call': {
        void handleToolCall(id, message.params)
        return
      }
      default: {
        send({
          id,
          error: { code: -32601, message: `Method not found: ${String(message.method)}` }
        })
      }
    }
  }

  const rl = createInterface({ input: io.input, crlfDelay: Infinity })
  rl.on('line', handleMessage)

  const closed = new Promise<void>((resolve) => {
    rl.once('close', () => {
      for (const pending of pendingClientRequests.values()) {
        pending.reject(new Error('MCP transport closed before elicitation response arrived'))
      }
      pendingClientRequests.clear()
      resolve()
    })
  })

  return { closed }
}

export async function runMcpAskQuestionServer(): Promise<void> {
  const { closed } = createMcpAskQuestionServer({
    input: process.stdin,
    output: process.stdout
  })
  await closed
}
