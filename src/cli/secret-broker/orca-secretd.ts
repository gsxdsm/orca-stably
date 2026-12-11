// orca-secretd: the only process that holds the 1Password service-account token. It runs as its own
// OS user (`_orcasecrets` on the Mac, a sidecar container on Linux), so the owner's user, and the
// bots that run as it, can talk to its socket but can't read the token, the approver list or the
// audit log. Started as `node orca-secretd.js --config <file>`.
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto'
import {
  appendFileSync,
  chmodSync,
  existsSync,
  readFileSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { createServer, type Socket } from 'node:net'
import type {
  SecretApprover,
  SecretBrokerCall,
  SecretBrokerReply
} from '../../shared/secrets/secret-broker-protocol'
import { fakeBackend, opBackend } from './secret-broker-backends'
import { parseSecretBrokerCall } from './secret-broker-call-parse'
import { SecretBrokerState } from './secret-broker-state'
import { SecretBrokerRefusal } from './secret-broker-store'

type BrokerConfig = {
  socketPath: string
  stateDir: string
  approversFile: string
  vault: string
  backend: { kind: 'op'; opPath: string; tokenFile: string } | { kind: 'fake'; itemsFile: string }
}

const MAX_CALL_BYTES = 256 * 1024

function readConfig(argv: string[]): BrokerConfig {
  const index = argv.indexOf('--config')
  if (index === -1 || !argv[index + 1]) {
    throw new Error('usage: orca-secretd --config <file>')
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: root-owned config the install script writes; a bad one fails at start.
  return JSON.parse(readFileSync(argv[index + 1], 'utf8')) as BrokerConfig
}

export function verifyEd25519(publicKey: string, message: Uint8Array, signature: string): boolean {
  try {
    const raw = Buffer.from(publicKey, 'base64')
    const sig = Buffer.from(signature, 'base64')
    if (raw.length !== 32 || sig.length !== 64) {
      return false
    }
    const key = createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: raw.toString('base64url') },
      format: 'jwk'
    })
    return verify(null, Buffer.from(message), key, sig)
  } catch {
    return false
  }
}

export function secretRequestHash(canonical: string): string {
  return createHash('sha512').update(canonical, 'utf8').digest('hex')
}

function readApprovers(file: string): SecretApprover[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
    const list =
      typeof parsed === 'object' && parsed !== null && 'approvers' in parsed ? parsed.approvers : []
    return Array.isArray(list) ? list.filter(isApprover) : []
  } catch {
    return []
  }
}

function isApprover(value: unknown): value is SecretApprover {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const entry: Partial<Record<keyof SecretApprover, unknown>> = value
  return (
    typeof entry.id === 'string' &&
    typeof entry.name === 'string' &&
    (entry.kind === 'host' || entry.kind === 'phone') &&
    typeof entry.publicKey === 'string'
  )
}

function log(line: string): void {
  process.stderr.write(`${new Date().toISOString()} ${line}\n`)
}

async function answer(state: SecretBrokerState, call: SecretBrokerCall): Promise<unknown> {
  switch (call.method) {
    case 'status':
      return state.status()
    case 'request':
      return state.request(call.facts, call.auth)
    case 'wait':
      return state.wait(call.requestId, call.claim)
    case 'fetch':
      return { value: await state.fetch(call.requestId, call.claim) }
    case 'complete':
      state.complete(call.requestId, call.claim, call.exitCode, call.durationMs)
      return {}
    case 'decide':
      return state.decide(
        call.requestId,
        call.choice,
        call.grantMinutes,
        call.pauseMinutes,
        call.auth
      )
    case 'view':
      return state.views(Array.isArray(call.requestIds) ? call.requestIds.slice(0, 200) : [])
    case 'grants':
      return state.liveGrants()
    case 'revoke':
      state.revoke(call.grantId)
      return {}
    case 'lock':
      state.lock()
      return {}
    case 'unlock':
      state.unlock(call.auth)
      return {}
    case 'unpause':
      state.unpause(call.botId, call.auth)
      return {}
    case 'audit':
      return null
    case 'refs':
      return state.refs()
  }
}

function readAudit(file: string, limit: number): unknown[] {
  if (!existsSync(file)) {
    return []
  }
  const lines = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean)
  return lines.slice(-Math.min(Math.max(limit, 1), 1000)).flatMap((line) => {
    try {
      return [JSON.parse(line)]
    } catch {
      return []
    }
  })
}

function readSaved(file: string): { locked: boolean; pauses: Record<string, number> } {
  const pauses: Record<string, number> = {}
  const saved = { locked: false, pauses }
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
    if (typeof parsed === 'object' && parsed !== null) {
      // A file that fails to parse locks nothing open: an unreadable lock stays locked.
      saved.locked = 'locked' in parsed ? parsed.locked !== false : true
      const pauses = 'pauses' in parsed ? parsed.pauses : null
      if (typeof pauses === 'object' && pauses !== null) {
        for (const [botId, until] of Object.entries(pauses)) {
          if (typeof until === 'number') {
            saved.pauses[botId] = until
          }
        }
      }
    }
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      saved.locked = true
    }
  }
  return saved
}

export function startSecretBroker(config: BrokerConfig): { close: () => void } {
  const auditFile = `${config.stateDir}/audit.jsonl`
  const stateFile = `${config.stateDir}/state.json`
  const saved = readSaved(stateFile)
  const backend =
    config.backend.kind === 'op'
      ? opBackend({
          opPath: config.backend.opPath,
          tokenFile: config.backend.tokenFile,
          vault: config.vault,
          home: config.stateDir
        })
      : fakeBackend({ itemsFile: config.backend.itemsFile, vault: config.vault })
  const state = new SecretBrokerState({
    now: () => Date.now(),
    vault: config.vault,
    approvers: () => readApprovers(config.approversFile),
    verify: verifyEd25519,
    hash: secretRequestHash,
    randomId: () => randomBytes(16).toString('hex'),
    audit: (line) => appendFileSync(auditFile, `${JSON.stringify(line)}\n`, { mode: 0o600 }),
    backend,
    saved,
    save: (next) => writeFileSync(stateFile, JSON.stringify(next), { mode: 0o600 }),
    setTimer: (run, ms) => {
      const timer = setTimeout(run, Math.max(ms, 0))
      return () => clearTimeout(timer)
    }
  })

  const serve = (socket: Socket): void => {
    let buffered = ''
    socket.setEncoding('utf8')
    socket.on('error', () => socket.destroy())
    socket.on('data', (chunk: string) => {
      buffered += chunk
      if (buffered.length > MAX_CALL_BYTES) {
        socket.destroy()
        return
      }
      const end = buffered.indexOf('\n')
      if (end === -1) {
        return
      }
      const line = buffered.slice(0, end)
      buffered = ''
      void (async () => {
        let reply: SecretBrokerReply
        try {
          const call = parseSecretBrokerCall(line)
          const result =
            call.method === 'audit' ? readAudit(auditFile, call.limit) : await answer(state, call)
          reply = { ok: true, result }
        } catch (error) {
          const refusal = error instanceof SecretBrokerRefusal
          if (!refusal) {
            log(`call failed: ${error instanceof Error ? error.name : 'error'}`)
          }
          reply = {
            ok: false,
            error: refusal ? error.code : 'failed',
            message: refusal ? error.message : 'The secret broker failed.'
          }
        }
        if (!socket.destroyed) {
          socket.end(`${JSON.stringify(reply)}\n`)
        }
      })()
    })
  }

  if (existsSync(config.socketPath)) {
    unlinkSync(config.socketPath)
  }
  const server = createServer(serve)
  server.listen(config.socketPath, () => {
    chmodSync(config.socketPath, 0o660)
    log(`listening (backend ${backend.kind}, vault "${config.vault}")`)
  })
  return { close: () => server.close() }
}

if (require.main === module) {
  const broker = startSecretBroker(readConfig(process.argv))
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      broker.close()
      process.exit(0)
    })
  }
}
