// The broker's state (requests, chat grants, pauses, lock) and the checks every operation shares.
import type {
  SecretApprover,
  SecretApproverKind,
  SecretAuditLine,
  SecretGrantView,
  SecretRefEntry,
  SecretRequestFacts,
  SecretRequestStatus,
  SecretSignature
} from '../../shared/secrets/secret-broker-protocol'
import {
  secretAdminMessage,
  SECRET_SIGNATURE_MAX_SKEW_MS,
  type SecretAdminAction
} from '../../shared/secrets/secret-signed-message'
import type { BrokerGrant, BrokerRequest } from './secret-broker-request'

export type SecretBackend = {
  kind: 'op' | 'fake'
  read: (ref: string) => Promise<string>
  refs: () => Promise<SecretRefEntry[]>
}

export type SecretBrokerDeps = {
  now: () => number
  vault: string
  approvers: () => SecretApprover[]
  verify: (publicKey: string, message: Uint8Array, signature: string) => boolean
  hash: (text: string) => string
  randomId: () => string
  audit: (line: SecretAuditLine) => void
  backend: SecretBackend
  saved: { locked: boolean; pauses: Record<string, number> }
  save: (saved: { locked: boolean; pauses: Record<string, number> }) => void
  setTimer: (run: () => void, ms: number) => () => void
}

export class SecretBrokerRefusal extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

type BotAsks = { denialsInRow: number; askTimes: number[] }

const SETTLED_KEEP_MS = 24 * 60 * 60 * 1000

export class SecretBrokerStore {
  protected readonly requests = new Map<string, BrokerRequest>()
  protected readonly grants = new Map<string, BrokerGrant>()
  protected readonly asks = new Map<string, BotAsks>()
  protected readonly lastUse = new Map<string, number>()
  protected locked: boolean
  protected readonly pauses: Map<string, number>

  constructor(protected readonly deps: SecretBrokerDeps) {
    this.locked = deps.saved.locked
    this.pauses = new Map(Object.entries(deps.saved.pauses))
  }

  liveGrants(): SecretGrantView[] {
    const now = this.deps.now()
    return [...this.grants.values()]
      .filter((grant) => !grant.revoked && grant.expiresAt > now && grant.reads < grant.maxReads)
      .map(({ revoked: _revoked, ...grant }) => grant)
  }

  protected liveGrantFor(facts: SecretRequestFacts): SecretGrantView | null {
    return (
      this.liveGrants().find(
        (grant) =>
          grant.botId === facts.botId && grant.chatId === facts.chatId && grant.ref === facts.ref
      ) ?? null
    )
  }

  protected checkSignature(
    auth: SecretSignature | undefined,
    kinds: SecretApproverKind[],
    message: Uint8Array
  ): SecretApprover {
    const approver = this.deps.approvers().find((entry) => entry.id === auth?.keyId)
    const now = this.deps.now()
    if (
      !auth ||
      !approver ||
      !kinds.includes(approver.kind) ||
      typeof auth.signedAt !== 'number' ||
      Math.abs(now - auth.signedAt) > SECRET_SIGNATURE_MAX_SKEW_MS ||
      !this.deps.verify(approver.publicKey, message, auth.signature)
    ) {
      throw new SecretBrokerRefusal(
        'bad-signature',
        'This was not signed by an approver enrolled with the secret broker.'
      )
    }
    return approver
  }

  protected checkAdmin(
    action: SecretAdminAction,
    target: string,
    auth: SecretSignature
  ): SecretApprover {
    return this.checkSignature(
      auth,
      ['host', 'phone'],
      secretAdminMessage(action, target, auth.signedAt)
    )
  }

  protected claimed(requestId: string, claim: string): BrokerRequest {
    this.sweep()
    const request = this.requests.get(requestId)
    if (!request || typeof claim !== 'string' || request.claim !== claim) {
      throw new SecretBrokerRefusal('not-found', 'No such secret request.')
    }
    return request
  }

  protected expire(requestId: string): void {
    const request = this.requests.get(requestId)
    if (request?.status === 'pending') {
      this.settle(request, 'expired', 'nobody answered')
    }
  }

  protected settle(request: BrokerRequest, status: SecretRequestStatus, reason: string): void {
    request.status = status
    request.decidedAt = this.deps.now()
    request.cancelTimer?.()
    this.deps.audit({
      at: this.deps.now(),
      event: status === 'expired' ? 'expired' : 'denied',
      requestId: request.id,
      botId: request.facts.botId,
      ref: request.facts.ref,
      reason
    })
    this.wake(request)
  }

  protected wake(request: BrokerRequest): void {
    for (const waiter of Array.from(request.waiters)) {
      waiter()
    }
  }

  protected sweep(): void {
    const now = this.deps.now()
    for (const request of this.requests.values()) {
      if (request.status === 'pending' && request.expiresAt <= now) {
        this.settle(request, 'expired', 'nobody answered')
      } else if (request.status !== 'pending' && request.createdAt < now - SETTLED_KEEP_MS) {
        this.requests.delete(request.id)
      }
    }
    for (const [id, grant] of this.grants) {
      if (grant.expiresAt < now - SETTLED_KEEP_MS) {
        this.grants.delete(id)
      }
    }
  }

  protected botAsks(botId: string): BotAsks {
    let bot = this.asks.get(botId)
    if (!bot) {
      bot = { denialsInRow: 0, askTimes: [] }
      this.asks.set(botId, bot)
    }
    return bot
  }

  protected persist(): void {
    this.deps.save({ locked: this.locked, pauses: Object.fromEntries(this.pauses) })
  }
}
