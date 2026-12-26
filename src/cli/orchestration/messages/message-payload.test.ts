import { describe, expect, it } from 'vitest'
import { getOptionalStructuredMessagePayload } from './message-payload'

describe('getOptionalStructuredMessagePayload', () => {
  it('encodes a structured wait payload with its Dispatch and requires a status and reason', () => {
    const flags = new Map<string, string | boolean>([
      ['dispatch-id', 'ctx_worker'],
      ['type', 'status'],
      ['wait-until', '4h'],
      ['body', 'Next scheduled check']
    ])
    expect(JSON.parse(getOptionalStructuredMessagePayload(flags)!)).toMatchObject({
      dispatchId: 'ctx_worker',
      waitUntil: expect.any(String)
    })
    flags.delete('body')
    expect(() => getOptionalStructuredMessagePayload(flags)).toThrow('reason')
    flags.set('body', 'wait')
    flags.set('type', 'heartbeat')
    expect(() => getOptionalStructuredMessagePayload(flags)).toThrow('status')
  })
})
