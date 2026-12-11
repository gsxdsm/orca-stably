// Checks a line from the socket before the broker acts on it: anyone in the client group can write
// here, so every field is untrusted. Hand-written, because the broker runs with no npm packages.
import type {
  SecretBrokerCall,
  SecretChoice,
  SecretMode,
  SecretRequestFacts,
  SecretSignature
} from '../../shared/secrets/secret-broker-protocol'
import { SecretBrokerRefusal } from './secret-broker-store'

type Fields = Record<string, unknown>

function bad(what: string): never {
  throw new SecretBrokerRefusal('bad-call', `Bad ${what}.`)
}

function record(value: unknown, what: string): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    bad(what)
  }
  const fields: Fields = {}
  for (const [key, entry] of Object.entries(value)) {
    fields[key] = entry
  }
  return fields
}

function text(value: unknown, what: string, max = 2000): string {
  return typeof value === 'string' && value.length <= max ? value : bad(what)
}

function id(value: unknown, what: string): string {
  return typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,200}$/.test(value) ? value : bad(what)
}

function count(value: unknown, what: string): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : bad(what)
}

function nullableCount(value: unknown, what: string): number | null {
  return value === null || value === undefined ? null : count(value, what)
}

function signature(value: unknown): SecretSignature {
  const fields = record(value, 'signature')
  return {
    keyId: id(fields.keyId, 'key id'),
    signedAt: count(fields.signedAt, 'signature time'),
    signature: text(fields.signature, 'signature', 200)
  }
}

const MODES: readonly SecretMode[] = ['inject', 'reveal']
const CHOICES: readonly SecretChoice[] = ['once', 'chat', 'deny']

function facts(value: unknown): SecretRequestFacts {
  const fields = record(value, 'request')
  const argv = Array.isArray(fields.argv) ? fields.argv : bad('command')
  const mode = MODES.find((entry) => entry === fields.mode) ?? bad('mode')
  return {
    ref: text(fields.ref, 'ref', 500),
    mode,
    envName: fields.envName === null ? null : text(fields.envName, 'env name', 128),
    argv: argv.slice(0, 200).map((arg) => text(arg, 'command', 4000)),
    cwd: text(fields.cwd, 'cwd', 4000),
    why: text(fields.why, 'reason', 500),
    botId: id(fields.botId, 'bot'),
    botName: text(fields.botName, 'bot name', 200),
    chatId: text(fields.chatId, 'chat', 200),
    chatTitle: fields.chatTitle === null ? null : text(fields.chatTitle, 'chat title', 300),
    itemNumber: nullableCount(fields.itemNumber, 'item'),
    host: text(fields.host, 'host', 200),
    waitSeconds: count(fields.waitSeconds, 'wait')
  }
}

export function parseSecretBrokerCall(line: string): SecretBrokerCall {
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch {
    bad('JSON')
  }
  const call = record(parsed, 'call')
  switch (call.method) {
    case 'status':
    case 'grants':
    case 'lock':
    case 'refs':
      return { method: call.method }
    case 'request':
      return { method: 'request', facts: facts(call.facts), auth: signature(call.auth) }
    case 'wait':
    case 'fetch':
      return {
        method: call.method,
        requestId: id(call.requestId, 'request'),
        claim: id(call.claim, 'claim')
      }
    case 'complete':
      return {
        method: 'complete',
        requestId: id(call.requestId, 'request'),
        claim: id(call.claim, 'claim'),
        exitCode: nullableCount(call.exitCode, 'exit code'),
        durationMs: count(call.durationMs, 'duration')
      }
    case 'decide':
      return {
        method: 'decide',
        requestId: id(call.requestId, 'request'),
        choice: CHOICES.find((entry) => entry === call.choice) ?? bad('choice'),
        grantMinutes: nullableCount(call.grantMinutes, 'grant minutes'),
        pauseMinutes: nullableCount(call.pauseMinutes, 'pause minutes'),
        auth: signature(call.auth)
      }
    case 'view':
      return {
        method: 'view',
        requestIds: (Array.isArray(call.requestIds) ? call.requestIds : bad('requests'))
          .slice(0, 200)
          .map((entry) => id(entry, 'request'))
      }
    case 'revoke':
      return { method: 'revoke', grantId: id(call.grantId, 'grant') }
    case 'unlock':
      return { method: 'unlock', auth: signature(call.auth) }
    case 'unpause':
      return { method: 'unpause', botId: id(call.botId, 'bot'), auth: signature(call.auth) }
    case 'audit':
      return { method: 'audit', limit: count(call.limit, 'limit') }
    default:
      return bad('method')
  }
}
