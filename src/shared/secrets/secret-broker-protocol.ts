// The wire between Orca and orca-secretd, the broker that alone holds the 1Password service-account
// token. One JSON line each way per connection. This file and its siblings in src/shared/secrets are
// copied beside the broker on install, so they may import only node: modules and each other.

export const SECRET_BROKER_PROTOCOL = 1

/** `inject`: the value goes into one command's environment, masked in its output. `reveal`: the bot
 *  is handed the value itself; it always needs its own card and a chat grant never covers it. */
export type SecretMode = 'inject' | 'reveal'

/** `once`: this request only. `chat`: this ref, this bot, this chat, for `grantMinutes`. */
export type SecretChoice = 'once' | 'chat' | 'deny'

export type SecretRequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'revoked'

/** Who may sign what: `host` is the Orca runtime on this computer (requests and its owner's desktop
 *  clicks); `phone` is a paired phone's Face ID-gated approver key (decisions only). */
export type SecretApproverKind = 'host' | 'phone'

export type SecretApprover = {
  id: string
  name: string
  kind: SecretApproverKind
  /** Raw Ed25519 public key, standard base64. */
  publicKey: string
}

/** What the bot asked for, as Orca filled it from the bot's session (not from the bot's flags). */
export type SecretRequestFacts = {
  ref: string
  mode: SecretMode
  /** The environment variable an inject request sets; null for reveal. */
  envName: string | null
  argv: string[]
  cwd: string
  why: string
  botId: string
  botName: string
  chatId: string
  chatTitle: string | null
  itemNumber: number | null
  host: string
  /** How long the card waits before Orca denies it. */
  waitSeconds: number
}

export type SecretSignature = { keyId: string; signedAt: number; signature: string }

export type SecretGrantView = {
  grantId: string
  botId: string
  botName: string
  chatId: string
  ref: string
  expiresAt: number
  reads: number
  maxReads: number
  approvedBy: string
}

/** Everything a card shows about a request; never its value or claim. */
export type SecretRequestView = {
  requestId: string
  requestHash: string
  status: SecretRequestStatus
  facts: SecretRequestFacts
  createdAt: number
  expiresAt: number
  choice: SecretChoice | null
  decidedBy: string | null
  decidedAt: number | null
  grant: SecretGrantView | null
  /** Set when the bot's asks were paused by this denial. */
  pausedUntil: number | null
  /** When this bot last used this ref, before this request. */
  lastUsedAt: number | null
}

export type SecretRefEntry = { vault: string; item: string; fields: string[] }

export type SecretBrokerStatus = {
  protocol: number
  backend: 'op' | 'fake'
  vault: string
  locked: boolean
  approvers: Omit<SecretApprover, 'publicKey'>[]
  pending: number
  grants: number
  pausedBots: { botId: string; until: number }[]
}

export type SecretAuditLine = {
  at: number
  event:
    | 'requested'
    | 'granted-by-chat'
    | 'approved'
    | 'denied'
    | 'expired'
    | 'refused'
    | 'read'
    | 'completed'
    | 'revoked'
    | 'locked'
    | 'unlocked'
    | 'unpaused'
  requestId?: string
  grantId?: string
  host?: string
  botId?: string
  botName?: string
  chatId?: string
  itemNumber?: number | null
  ref?: string
  envName?: string | null
  mode?: SecretMode
  argv?: string[]
  why?: string
  choice?: SecretChoice
  decidedBy?: string
  exitCode?: number | null
  durationMs?: number
  reason?: string
}

/** What `request` answers: approved at once by a live chat grant, or pending until a card is answered. */
export type SecretRequestOpened =
  | { status: 'pending'; requestId: string; claim: string; view: SecretRequestView }
  | { status: 'approved'; requestId: string; claim: string; view: SecretRequestView }
  | { status: 'refused'; reason: SecretRefusal; message: string; until?: number }

export type SecretRefusal =
  | 'locked'
  | 'paused'
  | 'too-many-pending'
  | 'hourly-limit'
  | 'bad-ref'
  | 'bad-signature'
  | 'value-in-request'

export type SecretBrokerCall =
  | { method: 'status' }
  | { method: 'request'; facts: SecretRequestFacts; auth: SecretSignature }
  | { method: 'wait'; requestId: string; claim: string }
  | { method: 'fetch'; requestId: string; claim: string }
  | {
      method: 'complete'
      requestId: string
      claim: string
      exitCode: number | null
      durationMs: number
    }
  | {
      method: 'decide'
      requestId: string
      choice: SecretChoice
      grantMinutes: number | null
      pauseMinutes: number | null
      auth: SecretSignature
    }
  | { method: 'view'; requestIds: string[] }
  | { method: 'grants' }
  | { method: 'revoke'; grantId: string }
  | { method: 'lock' }
  | { method: 'unlock'; auth: SecretSignature }
  | { method: 'unpause'; botId: string; auth: SecretSignature }
  | { method: 'audit'; limit: number }
  | { method: 'refs' }

export type SecretBrokerReply<T = unknown> =
  | { ok: true; result: T }
  | { ok: false; error: string; message: string }

/** How a settled request ends for the command that waited on it. */
export type SecretWaitResult = { status: SecretRequestStatus; view: SecretRequestView }
