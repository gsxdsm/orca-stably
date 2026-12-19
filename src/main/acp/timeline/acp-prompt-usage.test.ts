import { describe, expect, it } from 'vitest'
import { isAdmissibleAgentSessionContextUsage } from '../../../shared/agent-session/conversation-context/agent-session-context-usage-schema'
import { ANTIGRAVITY_ACP_DIALECT } from '../acp-dialects/antigravity-dialect'
import { AcpTimelineTranslator } from './acp-timeline-translator'

describe('ACP PromptResponse usage ingestion', () => {
  it('emits context.usage with cachedReadTokens and thoughtTokens before turn.end', () => {
    const translator = new AcpTimelineTranslator({
      sessionId: 'session-1',
      dialect: ANTIGRAVITY_ACP_DIALECT
    })
    translator.openPrompt('prompt-1', 100)
    const events = translator.promptResult(
      'prompt-1',
      {
        stopReason: 'end_turn',
        usage: {
          inputTokens: 2181,
          outputTokens: 11,
          cachedReadTokens: 17358,
          cachedWriteTokens: 0,
          thoughtTokens: 9,
          totalTokens: 19550
        }
      },
      200
    )

    const usageIndex = events.findIndex((event) => event.type === 'context.usage')
    const endIndex = events.findIndex((event) => event.type === 'turn.end')
    expect(usageIndex).toBeGreaterThanOrEqual(0)
    expect(endIndex).toBeGreaterThan(usageIndex)

    const usageEvent = events[usageIndex]
    expect(usageEvent?.type).toBe('context.usage')
    if (usageEvent?.type === 'context.usage') {
      expect(isAdmissibleAgentSessionContextUsage(usageEvent.usage)).toBe(true)
      expect(usageEvent.usage.used).toEqual({
        kind: 'estimate',
        capturedAt: 200,
        usage: {
          inputTokens: 2181,
          cacheCreationInputTokens: 0,
          cacheReadInputTokens: 17358,
          outputTokens: 11,
          thoughtTokens: 9,
          totalTokens: 19550
        }
      })
    }
  })

  it('skips all-zero usage reports', () => {
    const translator = new AcpTimelineTranslator({
      sessionId: 'session-1',
      dialect: ANTIGRAVITY_ACP_DIALECT
    })
    translator.openPrompt('prompt-1', 100)
    const events = translator.promptResult(
      'prompt-1',
      {
        stopReason: 'end_turn',
        usage: {
          inputTokens: 0,
          outputTokens: 0,
          cachedReadTokens: 0,
          cachedWriteTokens: 0,
          thoughtTokens: 0,
          totalTokens: 0
        }
      },
      200
    )

    expect(events.some((event) => event.type === 'context.usage')).toBe(false)
  })
})
