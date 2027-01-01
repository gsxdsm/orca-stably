import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { botItemAnswersText } from '../../../../src/shared/bots/items/bot-item-answer-lines'
import type { BotItemQuestionShape } from '../../../../src/shared/bots/items/bot-item-ask'
import type { BotItem, BotItemEvent } from '../../../../src/shared/bots/items/bot-items'
import { botItemWaitingAsk } from '../../../../src/shared/bots/items/bot-item-question-answers'

const require = createRequire(import.meta.url)
const { transformSync } = require('@babel/core') as {
  transformSync: (code: string, opts: Record<string, unknown>) => { code?: string | null } | null
}

vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) }
}))

const { flushNeedsYouAnswers, holdNeedsYouAnswer } =
  await import('../../bots/items/needs-you-held-answers')

afterEach(() => {
  vi.useRealTimers()
})

function makeItem(overrides: Partial<BotItem>): BotItem {
  return {
    uid: 'item-1',
    number: 1,
    owner: { botId: 'bot-1', name: 'Bot' },
    title: 'Deploy v2',
    description: null,
    doneMeans: null,
    status: 'needs_you',
    chat: { id: 'chat-1', kind: 'home', title: 'Home Chat' },
    madeBy: null,
    question: null,
    closeNote: null,
    wait: null,
    links: [],
    version: 1,
    lastEventId: 'e2',
    othersLastEventId: 'e2',
    snoozedUntil: null,
    lastActivityAt: 1000,
    createdAt: 1000,
    updatedAt: 1000,
    closedAt: null,
    ...overrides
  }
}

describe('OptionPager worklet closure', () => {
  it('does not capture props in any Reanimated worklet closure in BottomDrawer.tsx', () => {
    const filePath = path.resolve(import.meta.dirname, 'BottomDrawer.tsx')
    const source = readFileSync(filePath, 'utf8')
    const result = transformSync(source, {
      filename: filePath,
      babelrc: false,
      configFile: false,
      caller: { name: 'metro', platform: 'ios' },
      presets: [['babel-preset-expo', { jsxRuntime: 'automatic' }]]
    })

    const code = result?.code ?? ''
    const closures = [...code.matchAll(/const\[([^\]]+)\]=this\.__closure/g)].map(
      (match) => match[1]!
    )
    expect(closures.length).toBeGreaterThan(0)
    for (const closure of closures) {
      expect(closure.split(',')).not.toContain('props')
    }
    expect(closures.some((closure) => closure.split(',').includes('fill'))).toBe(true)
  })
})

describe('bot question answering flows', () => {
  it('answers single-ask via option tap without throwing', async () => {
    const sent: string[] = []
    const item = makeItem({
      question: {
        eventId: 'e2',
        text: 'Ship release now?',
        decisions: [
          {
            question: 'Ship release now?',
            replies: [
              { label: 'Yes, ship it', recommended: true },
              { label: 'Wait until tomorrow', recommended: false }
            ]
          }
        ]
      }
    })
    const events: BotItemEvent[] = [
      {
        id: 'e2',
        kind: 'commented',
        actor: { kind: 'bot', botId: 'bot-1', chatId: 'chat-1' },
        data: {
          ask: {
            questions: [
              {
                prompt: 'Ship release now?',
                options: [{ label: 'Yes, ship it' }, { label: 'Wait until tomorrow' }],
                recommended: 0
              }
            ]
          }
        },
        at: 1000
      }
    ]
    const waiting = botItemWaitingAsk(item, events)
    expect(waiting?.askId).toBe('e2')
    const chosen = waiting!.shape.decisions[0]!.replies[0]!.label

    holdNeedsYouAnswer(`item:${item.uid}`, `Sent "${chosen}"`, async () => {
      sent.push(chosen)
      return null
    })
    await flushNeedsYouAnswers()

    expect(sent).toEqual(['Yes, ship it'])
  })

  it('formats multi-ask option selections and custom replies without throwing', () => {
    const shape: BotItemQuestionShape = {
      body: '',
      decisions: [
        {
          question: 'Target channel?',
          replies: [
            { label: 'Beta', recommended: true },
            { label: 'Production', recommended: false }
          ]
        },
        {
          question: 'Alerts to enable?',
          multi: true,
          replies: [
            { label: 'Crash alerts', recommended: false },
            { label: 'Latency alerts', recommended: false }
          ]
        },
        {
          question: 'Release note?',
          replies: []
        }
      ]
    }
    const formatted = botItemAnswersText(shape, [
      'Beta',
      'Crash alerts, Latency alerts',
      'Shipped fix for iOS crash'
    ])
    expect(formatted).toContain('Target channel? → Beta')
    expect(formatted).toContain('Alerts to enable? → Crash alerts, Latency alerts')
    expect(formatted).toContain('Release note? → Shipped fix for iOS crash')
  })
})
