// The broker's limits, shared so cards and the CLI describe the same numbers it enforces.

/** "Allow in this chat" choices, in minutes; the first is the default. No "always". */
export const SECRET_GRANT_MINUTE_CHOICES = [15, 60, 240] as const
export const SECRET_GRANT_DEFAULT_MINUTES = 15
export const SECRET_GRANT_MAX_MINUTES = 240
/** Reads one chat grant allows before it needs a new card. */
export const SECRET_GRANT_MAX_READS = 30

/** How long a card waits for an answer before Orca denies it. */
export const SECRET_WAIT_DEFAULT_SECONDS = 10 * 60
export const SECRET_WAIT_MAX_SECONDS = 30 * 60
/** How long an approved request may still be fetched by its command. */
export const SECRET_FETCH_WINDOW_MS = 5 * 60 * 1000

export const SECRET_MAX_PENDING_PER_BOT = 3
export const SECRET_MAX_ASKS_PER_BOT_PER_HOUR = 20
/** Denials in a row that pause a bot's asks, and for how long. */
export const SECRET_DENIALS_TO_PAUSE = 3
export const SECRET_PAUSE_MINUTES = 30

/** The CLI exits with this when a request was denied, expired, refused or revoked. */
export const SECRET_NOT_APPROVED_EXIT_CODE = 77

/** Where Orca looks for the broker's socket unless ORCA_SECRETD_SOCKET names another. */
export const SECRET_BROKER_DEFAULT_SOCKET = '/Library/OrcaSecrets/run/orca-secretd.sock'

/** `op://<vault>/<item>/<field>` or `op://<vault>/<item>/<section>/<field>`. */
export function parseSecretRef(
  ref: string
): { vault: string; item: string; section: string | null; field: string } | null {
  const match = /^op:\/\/([^/]+)\/([^/]+)\/(?:([^/]+)\/)?([^/]+)$/.exec(ref.trim())
  if (!match) {
    return null
  }
  const [, vault, item, section, field] = match
  return { vault, item, section: section ?? null, field }
}
