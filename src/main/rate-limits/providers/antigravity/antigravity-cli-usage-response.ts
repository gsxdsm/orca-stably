import { redactString } from '../../../../shared/observability/redactor'
import { stripTerminalControl } from '../../../../shared/terminal/protocol/escape/terminal-control-stripping'
import {
  parseAntigravityQuotaSummary,
  type AntigravityQuotaReading
} from './antigravity-user-status-quota'

const AGY_MESSAGE_MAX_LENGTH = 180

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parseJsonObjectFromStdout(stdout: string): Record<string, unknown> | null {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (isRecord(parsed)) {
      return parsed
    }
  } catch {
    // Fall through to line-by-line scan in case non-JSON lines precede the JSON envelope.
  }
  const lines = trimmed.split('\n')
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i]?.trim()
    if (!line || !line.startsWith('{')) {
      continue
    }
    try {
      const parsed: unknown = JSON.parse(line)
      if (isRecord(parsed)) {
        return parsed
      }
    } catch {
      continue
    }
  }
  return null
}

function readEnvelopeError(envelope: Record<string, unknown>): string | null {
  if (typeof envelope.error === 'string' && envelope.error.trim()) {
    return envelope.error.trim()
  }
  if (isRecord(envelope.error) && typeof envelope.error.message === 'string') {
    const message = envelope.error.message.trim()
    if (message) {
      return message
    }
  }
  if (
    typeof envelope.status === 'string' &&
    envelope.status.toUpperCase() === 'ERROR' &&
    typeof envelope.response === 'string' &&
    envelope.response.trim()
  ) {
    return envelope.response.trim()
  }
  return null
}

export function parseAntigravityCliUsageStdout(stdout: string): {
  reading: AntigravityQuotaReading | null
  envelopeError: string | null
} {
  const envelope = parseJsonObjectFromStdout(stdout)
  if (!envelope) {
    return { reading: null, envelopeError: null }
  }
  const envelopeError = readEnvelopeError(envelope)
  if (envelopeError) {
    return { reading: null, envelopeError }
  }
  const commandData =
    isRecord(envelope.command) && isRecord(envelope.command.data) ? envelope.command.data : null
  const reading = parseAntigravityQuotaSummary(commandData ?? envelope)
  return { reading, envelopeError: null }
}

/** Extract a diagnostic line from stderr when `agy usage` fails without a stdout JSON envelope. */
export function readAntigravityCliStderrError(stderr: string, allowAnyLine = false): string | null {
  const lines = stripTerminalControl(stderr)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length === 0) {
    return null
  }
  const errorLine = lines.find((line) => /^error:/i.test(line)) ?? (allowAnyLine ? lines[0] : null)
  if (!errorLine) {
    return null
  }
  return errorLine.replace(/^error:\s*/i, '').trim() || errorLine
}

export function formatAgyCliErrorForDisplay(text: string): string | null {
  const line = redactString(stripTerminalControl(text))
    .split('\n')
    .map((part) => part.trim())
    .find(Boolean)
  if (!line) {
    return null
  }
  const chars = [...line]
  if (chars.length <= AGY_MESSAGE_MAX_LENGTH) {
    return line
  }
  const kept = chars.slice(0, AGY_MESSAGE_MAX_LENGTH - 1).join('')
  return `${kept.trimEnd()}…`
}

export function agyCliOutputShowsSignedOut(output: string): boolean {
  return /authentication required|please visit the url|not (?:logged|signed) in|no credentials/i.test(
    output
  )
}
