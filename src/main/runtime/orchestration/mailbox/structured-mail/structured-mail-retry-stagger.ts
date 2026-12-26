/** Minimum spacing between concurrent mailbox retry deadlines to avoid lockstep retry storms. */
export const DEFAULT_STRUCTURED_MAIL_RETRY_STAGGER_MS = 2_500

export function staggerStructuredMailRetryDeadline(
  states: ReadonlyMap<string, { deadline: number | null }>,
  mailboxHandle: string,
  baseDeadline: number,
  staggerMs: number
): number {
  if (staggerMs <= 0) {
    return baseDeadline
  }
  const existing: number[] = []
  for (const [otherHandle, otherState] of states) {
    if (otherHandle !== mailboxHandle && otherState.deadline !== null) {
      existing.push(otherState.deadline)
    }
  }
  if (existing.length === 0) {
    return baseDeadline
  }
  existing.sort((a, b) => a - b)
  let candidate = baseDeadline
  for (const deadline of existing) {
    if (Math.abs(candidate - deadline) < staggerMs) {
      candidate = deadline + staggerMs
    }
  }
  return candidate
}
