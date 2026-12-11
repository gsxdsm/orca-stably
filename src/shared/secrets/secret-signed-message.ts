// The exact bytes an approver key signs. Shared by the broker (verifies), the Orca runtime (signs
// requests and desktop clicks) and the phone (signs its decisions), so all three agree byte for byte.
// No node: imports: the phone's page bundle uses it too.
import type { SecretChoice, SecretRequestFacts } from './secret-broker-protocol'

export const SECRET_REQUEST_DOMAIN = 'orca-secret-request/v1'
export const SECRET_DECISION_DOMAIN = 'orca-secret-decision/v1'
export const SECRET_ADMIN_DOMAIN = 'orca-secret-admin/v1'

/** A signature older (or newer) than this is refused, so a captured one can't be replayed later. */
export const SECRET_SIGNATURE_MAX_SKEW_MS = 2 * 60 * 1000

/** The facts a request hash covers: what the owner approves. */
export function secretRequestCanonical(facts: SecretRequestFacts): string {
  return JSON.stringify([
    facts.ref,
    facts.mode,
    facts.envName,
    facts.argv,
    facts.cwd,
    facts.why,
    facts.botId,
    facts.chatId,
    facts.host
  ])
}

function text(domain: string, fields: unknown[]): string {
  return `${domain}\n${JSON.stringify(fields)}`
}

function encode(domain: string, fields: unknown[]): Uint8Array {
  return new TextEncoder().encode(text(domain, fields))
}

export function secretRequestMessage(requestHash: string, signedAt: number): Uint8Array {
  return encode(SECRET_REQUEST_DOMAIN, [requestHash, signedAt])
}

export type SecretDecisionFields = {
  requestId: string
  requestHash: string
  choice: SecretChoice
  grantMinutes: number | null
  pauseMinutes: number | null
  signedAt: number
}

/** The decision as text, for the phone, whose Face ID key signs its UTF-8. */
export function secretDecisionText(fields: SecretDecisionFields): string {
  return text(SECRET_DECISION_DOMAIN, decisionFields(fields))
}

export function secretDecisionMessage(fields: SecretDecisionFields): Uint8Array {
  return encode(SECRET_DECISION_DOMAIN, decisionFields(fields))
}

function decisionFields(fields: SecretDecisionFields): unknown[] {
  return [
    fields.requestId,
    fields.requestHash,
    fields.choice,
    fields.grantMinutes,
    fields.pauseMinutes,
    fields.signedAt
  ]
}

export type SecretAdminAction = 'unlock' | 'unpause'

export function secretAdminMessage(
  action: SecretAdminAction,
  target: string,
  signedAt: number
): Uint8Array {
  return encode(SECRET_ADMIN_DOMAIN, [action, target, signedAt])
}

export function secretAdminText(
  action: SecretAdminAction,
  target: string,
  signedAt: number
): string {
  return text(SECRET_ADMIN_DOMAIN, [action, target, signedAt])
}
