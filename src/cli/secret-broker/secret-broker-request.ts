// One request and one chat grant as the broker holds them, and what a card may see of them.
import type {
  SecretAuditLine,
  SecretChoice,
  SecretGrantView,
  SecretRequestFacts,
  SecretRequestStatus,
  SecretRequestView
} from '../../shared/secrets/secret-broker-protocol'

export type BrokerRequest = {
  id: string
  facts: SecretRequestFacts
  hash: string
  claim: string
  status: SecretRequestStatus
  createdAt: number
  expiresAt: number
  choice: SecretChoice | null
  decidedBy: string | null
  decidedAt: number | null
  grantId: string | null
  fetched: boolean
  pausedUntil: number | null
  lastUsedAt: number | null
  waiters: Set<() => void>
  cancelTimer: (() => void) | null
}

export type BrokerGrant = Omit<SecretGrantView, 'reads'> & { reads: number; revoked: boolean }

export function requestView(
  request: BrokerRequest,
  grants: Map<string, BrokerGrant>
): SecretRequestView {
  const grant = request.grantId ? (grants.get(request.grantId) ?? null) : null
  return {
    requestId: request.id,
    requestHash: request.hash,
    status: request.status,
    facts: request.facts,
    createdAt: request.createdAt,
    expiresAt: request.expiresAt,
    choice: request.choice,
    decidedBy: request.decidedBy,
    decidedAt: request.decidedAt,
    grant: grant
      ? {
          grantId: grant.grantId,
          botId: grant.botId,
          botName: grant.botName,
          chatId: grant.chatId,
          ref: grant.ref,
          // A revoked grant reads as long ended.
          expiresAt: grant.revoked ? 0 : grant.expiresAt,
          reads: grant.reads,
          maxReads: grant.maxReads,
          approvedBy: grant.approvedBy
        }
      : null,
    pausedUntil: request.pausedUntil,
    lastUsedAt: request.lastUsedAt
  }
}

export function lastUseKey(botId: string, ref: string): string {
  return `${botId}\n${ref}`
}

export function auditFacts(facts: SecretRequestFacts): Omit<SecretAuditLine, 'at' | 'event'> {
  return {
    host: facts.host,
    botId: facts.botId,
    botName: facts.botName,
    chatId: facts.chatId,
    itemNumber: facts.itemNumber,
    ref: facts.ref,
    envName: facts.envName,
    mode: facts.mode,
    argv: facts.argv,
    why: facts.why
  }
}
