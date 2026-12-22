import { PassThrough } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { ASK_QUESTION_TOOL_NAME, createMcpAskQuestionServer } from './mcp-ask-question.js'

function readLines(stream: PassThrough): { next: () => Promise<Record<string, unknown>> } {
  const queue: Record<string, unknown>[] = []
  const waiters: ((msg: Record<string, unknown>) => void)[] = []
  let buffer = ''
  stream.on('data', (chunk: Buffer | string) => {
    buffer += chunk.toString()
    for (let idx = buffer.indexOf('\n'); idx !== -1; idx = buffer.indexOf('\n')) {
      const line = buffer.slice(0, idx).trim()
      buffer = buffer.slice(idx + 1)
      if (!line) {
        continue
      }
      const parsed = JSON.parse(line) as Record<string, unknown>
      const waiter = waiters.shift()
      if (waiter) {
        waiter(parsed)
      } else {
        queue.push(parsed)
      }
    }
  })
  return {
    next: () => {
      const existing = queue.shift()
      if (existing) {
        return Promise.resolve(existing)
      }
      return new Promise((resolve) => waiters.push(resolve))
    }
  }
}

describe('mcp-ask-question', () => {
  it('handles initialize, tools/list, tools/call -> elicitation/create round-trip, and cancel', async () => {
    const input = new PassThrough()
    const output = new PassThrough()
    const responses = readLines(output)
    const { closed } = createMcpAskQuestionServer({ input, output })

    const send = (payload: Record<string, unknown>) => {
      input.write(`${JSON.stringify({ jsonrpc: '2.0', ...payload })}\n`)
    }

    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } })
    const init = await responses.next()
    expect(init.id).toBe(1)
    expect((init.result as Record<string, unknown>).protocolVersion).toBe('2025-11-25')

    send({ id: 2, method: 'tools/list' })
    const list = await responses.next()
    const tools = ((list.result as Record<string, unknown>).tools as { name: string }[]) ?? []
    expect(tools.map((tool) => tool.name)).toEqual([ASK_QUESTION_TOOL_NAME])

    send({
      id: 3,
      method: 'tools/call',
      params: {
        name: ASK_QUESTION_TOOL_NAME,
        arguments: {
          question: 'Pick a color',
          options: ['Blue', 'Green'],
          allowOther: false
        }
      }
    })
    const elicitReq = await responses.next()
    expect(elicitReq.method).toBe('elicitation/create')
    expect((elicitReq.params as Record<string, unknown>).mode).toBe('form')

    send({
      id: elicitReq.id as number,
      result: { action: 'accept', content: { q1: 'opt_1' } }
    })
    const callResult = await responses.next()
    expect(callResult.id).toBe(3)
    const content = (callResult.result as { content: { text: string }[] }).content
    expect(JSON.parse(content[0]!.text)).toEqual({
      status: 'answered',
      answers: [{ question: 'Pick a color', selected: ['Green'] }]
    })

    send({
      id: 4,
      method: 'tools/call',
      params: {
        name: ASK_QUESTION_TOOL_NAME,
        arguments: { questions: [{ question: 'Continue?', options: ['Yes', 'No'] }] }
      }
    })
    const cancelReq = await responses.next()
    send({ id: cancelReq.id as number, result: { action: 'cancel' } })
    const cancelResult = await responses.next()
    const cancelContent = (cancelResult.result as { content: { text: string }[] }).content
    expect(JSON.parse(cancelContent[0]!.text)).toEqual({
      status: 'cancelled',
      answers: []
    })

    input.end()
    await closed
  })
})
