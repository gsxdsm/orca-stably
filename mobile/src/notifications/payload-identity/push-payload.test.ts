import { describe, expect, it } from 'vitest'
import { readOrcaPushPayload } from './push-payload'

describe('push payload reply target decoding', () => {
  it('keeps the same exact target through APNs objects and string-valued FCM data', () => {
    for (const target of [
      { type: 'terminal', terminal: 'terminal-17', expectedIncarnationId: 'process-23' },
      { type: 'chat', sessionId: 'chat-42' },
      { type: 'bot-item', itemUid: 'item-11' },
      { type: 'group', groupId: 'group-7' }
    ]) {
      expect(
        readOrcaPushPayload({ orca: { hostFingerprint: 'paired-host-key1', replyTarget: target } })
          ?.replyTarget
      ).toEqual(target)
      expect(
        readOrcaPushPayload({
          hostFingerprint: 'paired-host-key1',
          replyTarget: JSON.stringify(target)
        })?.replyTarget
      ).toEqual(target)
    }
  })
})
