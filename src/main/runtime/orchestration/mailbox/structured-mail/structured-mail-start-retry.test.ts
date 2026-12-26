import { afterEach, expect, it, vi } from 'vitest'
import { testOrcaSessionId } from '../../../../../shared/agent-session/identity/orca-session-address-test-fixture'
import {
  DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS,
  StructuredMailStartRetry
} from './structured-mail-start-retry'

const SESSION = testOrcaSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a21')
const row = { mailbox_handle: 'm', message_id: 'x', session_id: SESSION, minted_at_ms: 0 }

afterEach(() => {
  vi.useRealTimers()
})

it('staggers concurrent mailbox retry deadlines instead of firing a lockstep retry storm', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  const fired: { mailbox: string; at: number }[] = []
  const start = Date.now()
  const retry = new StructuredMailStartRetry((mailbox) => {
    fired.push({ mailbox, at: Date.now() - start })
  })

  retry.scheduleRefused('m1', SESSION, false, start)
  retry.scheduleRefused('m2', SESSION, false, start)
  retry.due({ ...row, mailbox_handle: 'm3', operation_id: 'op-3' }, start)

  vi.advanceTimersByTime(10_000)
  expect(fired).toEqual([{ mailbox: 'm1', at: 10_000 }])

  vi.advanceTimersByTime(DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS)
  expect(fired).toEqual([
    { mailbox: 'm1', at: 10_000 },
    { mailbox: 'm2', at: 10_000 + DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS }
  ])

  vi.advanceTimersByTime(DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS)
  expect(fired).toEqual([
    { mailbox: 'm1', at: 10_000 },
    { mailbox: 'm2', at: 10_000 + DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS },
    { mailbox: 'm3', at: 10_000 + DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS * 2 }
  ])
})
