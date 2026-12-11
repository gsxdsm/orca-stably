import { generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import type {
  SecretApprover,
  SecretRequestFacts
} from '../../shared/secrets/secret-broker-protocol'
import { SecretOutputMasker } from '../../shared/secrets/secret-output-masker'
import {
  secretDecisionMessage,
  secretRequestCanonical,
  secretRequestMessage
} from '../../shared/secrets/secret-signed-message'
import { secretRequestHash, verifyEd25519 } from './orca-secretd'
import { SecretBrokerState } from './secret-broker-state'

const VALUE = 'npm_s3cr3t-T0KEN/value+'

function keyPair(id: string, kind: SecretApprover['kind']) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const raw = Buffer.from(String(publicKey.export({ format: 'jwk' }).x), 'base64url')
  return {
    approver: { id, name: id, kind, publicKey: raw.toString('base64') },
    sign: (message: Uint8Array) => sign(null, Buffer.from(message), privateKey).toString('base64')
  }
}

function setup() {
  let now = 1_000_000
  const timers: { at: number; run: () => void }[] = []
  const host = keyPair('host', 'host')
  const phone = keyPair('phone', 'phone')
  const reads: string[] = []
  const state = new SecretBrokerState({
    now: () => now,
    vault: 'Orca agents',
    approvers: () => [host.approver, phone.approver],
    verify: verifyEd25519,
    hash: secretRequestHash,
    randomId: (() => {
      let next = 0
      return () => `id${++next}`
    })(),
    audit: () => {},
    backend: {
      kind: 'fake',
      read: async (ref) => {
        reads.push(ref)
        return VALUE
      },
      refs: async () => []
    },
    saved: { locked: false, pauses: {} },
    save: () => {},
    setTimer: (run, ms) => {
      const timer = { at: now + ms, run }
      timers.push(timer)
      return () => timers.splice(timers.indexOf(timer), 1)
    }
  })
  const facts = (over: Partial<SecretRequestFacts> = {}): SecretRequestFacts => ({
    ref: 'op://Orca agents/npm publish/token',
    mode: 'inject',
    envName: 'NPM_TOKEN',
    argv: ['npm', 'publish'],
    cwd: '/tmp/widget',
    why: 'publish 1.4',
    botId: 'bot-a',
    botName: 'Releaser',
    chatId: 'chat-1',
    chatTitle: null,
    itemNumber: 212,
    host: 'Mac Studio',
    waitSeconds: 600,
    ...over
  })
  const ask = (f: SecretRequestFacts, signer = host) => {
    const hash = secretRequestHash(secretRequestCanonical(f))
    return state.request(f, {
      keyId: signer.approver.id,
      signedAt: now,
      signature: signer.sign(secretRequestMessage(hash, now))
    })
  }
  const decide = (
    requestId: string,
    requestHash: string,
    choice: 'once' | 'chat' | 'deny',
    signer = phone,
    grantMinutes: number | null = null
  ) =>
    state.decide(requestId, choice, grantMinutes, null, {
      keyId: signer.approver.id,
      signedAt: now,
      signature: signer.sign(
        secretDecisionMessage({
          requestId,
          requestHash,
          choice,
          grantMinutes,
          pauseMinutes: null,
          signedAt: now
        })
      )
    })
  return {
    state,
    facts,
    ask,
    decide,
    host,
    phone,
    reads,
    advance: (ms: number) => {
      now += ms
      for (const timer of timers.filter((entry) => entry.at <= now)) {
        timer.run()
      }
    }
  }
}

describe('secret broker', () => {
  it('only accepts requests signed by the host key and decisions signed by an approver', () => {
    const { ask, facts, phone, decide, state } = setup()
    expect(() => ask(facts(), phone)).toThrow(/not signed/)
    const opened = ask(facts())
    if (opened.status !== 'pending') {
      throw new Error('expected pending')
    }
    // A decision signed over another request's hash is refused.
    expect(() => decide(opened.requestId, 'f'.repeat(128), 'once')).toThrow(/not signed/)
    expect(state.views([opened.requestId])[0].status).toBe('pending')
  })

  it('reads a value once per allow-once, and refuses a second fetch', async () => {
    const { ask, facts, decide, state, reads } = setup()
    const opened = ask(facts())
    if (opened.status !== 'pending') {
      throw new Error('expected pending')
    }
    await expect(state.fetch(opened.requestId, opened.claim)).rejects.toThrow(/pending/)
    decide(opened.requestId, opened.view.requestHash, 'once')
    await expect(state.fetch(opened.requestId, 'wrong-claim')).rejects.toThrow(/No such/)
    await expect(state.fetch(opened.requestId, opened.claim)).resolves.toBe(VALUE)
    await expect(state.fetch(opened.requestId, opened.claim)).rejects.toThrow(/already used/)
    expect(reads).toHaveLength(1)
  })

  it('a chat grant covers only its bot, chat and ref, never reveal, and ends on revoke', () => {
    const { ask, facts, decide, state } = setup()
    const first = ask(facts())
    if (first.status !== 'pending') {
      throw new Error('expected pending')
    }
    const view = decide(first.requestId, first.view.requestHash, 'chat', undefined, 60)
    expect(ask(facts({ argv: ['npm', 'whoami'] })).status).toBe('approved')
    expect(ask(facts({ chatId: 'chat-2' })).status).toBe('pending')
    expect(ask(facts({ mode: 'reveal', envName: null })).status).toBe('pending')
    state.revoke(view.grant!.grantId)
    expect(ask(facts({ botId: 'bot-b' })).status).toBe('pending')
  })

  it('denies an unanswered request when it expires and pauses after three denials', () => {
    const { ask, facts, decide, state, advance } = setup()
    const opened = ask(facts())
    advance(601_000)
    if (opened.status === 'refused') {
      throw new Error('expected opened')
    }
    expect(state.views([opened.requestId])[0].status).toBe('expired')
    for (let index = 0; index < 3; index++) {
      const next = ask(facts())
      if (next.status !== 'pending') {
        throw new Error('expected pending')
      }
      decide(next.requestId, next.view.requestHash, 'deny')
    }
    const paused = ask(facts())
    expect(paused).toMatchObject({ status: 'refused', reason: 'paused' })
  })

  it('refuses refs outside the vault and a command that already carries the value', async () => {
    const { ask, facts, decide, state } = setup()
    expect(ask(facts({ ref: 'op://Private/bank/password' }))).toMatchObject({ reason: 'bad-ref' })
    const opened = ask(facts({ argv: ['echo', VALUE] }))
    if (opened.status !== 'pending') {
      throw new Error('expected pending')
    }
    decide(opened.requestId, opened.view.requestHash, 'once')
    await expect(state.fetch(opened.requestId, opened.claim)).rejects.toThrow(/already contains/)
  })
})

describe('secret output masker', () => {
  it('masks the value and its encodings even when split across chunks', () => {
    const masker = new SecretOutputMasker([VALUE])
    const b64 = Buffer.from(VALUE).toString('base64')
    const text = `token=${VALUE} b64=${b64} url=${encodeURIComponent(VALUE)} done\n`
    let out = ''
    for (let index = 0; index < text.length; index += 3) {
      out += masker.push(text.slice(index, index + 3))
    }
    out += masker.flush()
    expect(out).toBe(
      'token=<concealed by Orca> b64=<concealed by Orca> url=<concealed by Orca> done\n'
    )
  })
})
