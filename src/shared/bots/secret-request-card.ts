// A bot's request for a 1Password secret, as a card in its chat. Orca writes it from the broker's
// request (bots can't post it); the card reads the request's live state from the broker by id, so it
// settles on every client. Older clients and the phone's host line paint its `text`.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type {
  AgentJournalItemBody,
  AgentJournalPlainStatusItem
} from '../agent-session/journal/agent-session-journal-types'

export const SECRET_REQUEST_CARD_PRESENTATION = 'secret-request'

export const SecretRequestCardSchema = lazyZodSchema(() =>
  z.object({
    requestId: z.string().regex(/^[A-Za-z0-9_.:-]{1,200}$/),
    botId: z.string().min(1).max(200),
    botName: z.string().max(200),
    /** `op://vault/item/field`, for the fallback line and a card the broker no longer knows. */
    ref: z.string().max(500),
    mode: z.enum(['inject', 'reveal']),
    envName: z.string().max(128).nullable()
  })
)
export type SecretRequestCard = z.infer<typeof SecretRequestCardSchema>

/** "npm publish → token" from `op://Orca agents/npm publish/token`. */
export function secretRefLabel(ref: string): string {
  const parts = ref.replace(/^op:\/\//, '').split('/')
  return parts.length >= 3 ? `${parts[1]} → ${parts.at(-1)}` : ref
}

export function secretRequestCardText(card: SecretRequestCard): string {
  const what = secretRefLabel(card.ref)
  return card.mode === 'reveal'
    ? `${card.botName} asks to SEE the secret ${what}. Answer in Orca.`
    : `${card.botName} wants the secret ${what} as ${card.envName ?? 'an env var'} for one command. Answer in Orca.`
}

export function secretRequestCardBody(
  card: SecretRequestCard
): AgentJournalPlainStatusItem & { secretRequest: SecretRequestCard } {
  return {
    kind: 'status',
    text: secretRequestCardText(card),
    presentation: SECRET_REQUEST_CARD_PRESENTATION,
    secretRequest: card
  }
}

/** The card on a journal item, or null when it carries none or one this build can't read. */
export function secretRequestCardOf(body: AgentJournalItemBody): SecretRequestCard | null {
  if (!('secretRequest' in body)) {
    return null
  }
  const parsed = SecretRequestCardSchema.safeParse(body.secretRequest)
  return parsed.success ? parsed.data : null
}
