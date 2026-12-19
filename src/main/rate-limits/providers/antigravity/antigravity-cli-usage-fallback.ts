import { stat } from 'node:fs/promises'
import { runProcess } from '@orca/process-host'
import { TUI_AGENT_CONFIG } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import {
  hasReachedAppVersion,
  parseCliVersion
} from '../../../../shared/app-lifecycle/identity/app-version'
import { antigravityNoUsageYetReading } from '../../../../shared/agent-usage/rate-limits/antigravity-statusline-usage'
import type {
  ProviderRateLimits,
  UsageRateLimitFailureKind
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { resolveCommandOnLocalPath } from '../../../ipc/command-path/command-path-resolver'
import { resolveHiddenProbeCwd, withHiddenProbeCwdRecovery } from '../../../lib/hidden-probe-cwd'
import { hostShellEnvironment } from '../../../runtime/agent-session/environment/structured-agent-shell-environment'
import {
  agyCliOutputShowsSignedOut,
  formatAgyCliErrorForDisplay,
  parseAntigravityCliUsageStdout,
  readAntigravityCliStderrError
} from './antigravity-cli-usage-response'
import type { AntigravityQuotaReading } from './antigravity-user-status-quota'

// `agy usage` (added in 1.5.22) reads quota without starting a conversation or spending turns.
// Never fall back to `agy -p /usage` or pass `--print-timeout` (rejected by 1.5.22).
export const ANTIGRAVITY_MIN_USAGE_SUBCOMMAND_VERSION = '1.5.22'
export const ANTIGRAVITY_CLI_USAGE_ARGS: readonly string[] = ['usage', '--output-format', 'json']
export const ANTIGRAVITY_CLI_VERSION_ARGS: readonly string[] = ['--version']
export const ANTIGRAVITY_CLI_USAGE_TIMEOUT_MS = 30_000
export const ANTIGRAVITY_CLI_VERSION_TIMEOUT_MS = 5_000
export const ANTIGRAVITY_CLI_USAGE_MAX_OUTPUT_BYTES = 1024 * 1024
export const ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS = 15 * 60 * 1000
export const ANTIGRAVITY_CLI_FALLBACK_CREDENTIAL_SOURCE = 'antigravity-cli-usage'
export const ANTIGRAVITY_CLI_ENV = {
  AGY_CLI_DISABLE_AUTO_UPDATE: 'true'
} as const

const VERSION_CACHE_FALLBACK_TTL_MS = 15 * 60 * 1000

type BinaryStat = { mtimeMs: number | null; size: number | null }
type CachedVersionEntry = BinaryStat & { version: string | null; checkedAt: number }

const versionCache = new Map<string, CachedVersionEntry>()
let lastFallbackAttemptAtMs: number | null = null

export type AntigravityCliFallbackDependencies = {
  runCommand?: typeof runProcess
  resolveCommand?: typeof resolveCommandOnLocalPath
  resolveEnvironment?: () => Promise<NodeJS.ProcessEnv>
  resolveCwd?: () => string
  statBinary?: (program: string) => Promise<BinaryStat>
  platform?: NodeJS.Platform
  now?: () => number
}

export type FetchAntigravityCliFallbackOptions = AntigravityCliFallbackDependencies & {
  signal?: AbortSignal
  force?: boolean
}

export function resetAntigravityCliFallbackStateForTests(): void {
  versionCache.clear()
  lastFallbackAttemptAtMs = null
}

export function isAgyUsageSubcommandSupported(version: string | null): boolean {
  return version !== null && hasReachedAppVersion(version, ANTIGRAVITY_MIN_USAGE_SUBCOMMAND_VERSION)
}

export function canAttemptAntigravityCliFallback(now: number, force = false): boolean {
  if (force || lastFallbackAttemptAtMs === null) {
    return true
  }
  const elapsed = now - lastFallbackAttemptAtMs
  return elapsed < 0 || elapsed >= ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS
}

async function defaultStatBinary(program: string): Promise<BinaryStat> {
  try {
    const info = await stat(program)
    return { mtimeMs: info.mtimeMs, size: info.size }
  } catch {
    return { mtimeMs: null, size: null }
  }
}

function buildCliFailure(
  status: 'unavailable' | 'error',
  failureKind: UsageRateLimitFailureKind,
  message: string,
  now: number
): ProviderRateLimits {
  return {
    provider: 'antigravity',
    session: null,
    weekly: null,
    updatedAt: now,
    error: message,
    status,
    usageMetadata: {
      source: 'cli',
      attemptedSources: ['cli'],
      failureKind,
      credentialSource: ANTIGRAVITY_CLI_FALLBACK_CREDENTIAL_SOURCE
    }
  }
}

function buildCliOkResult(reading: AntigravityQuotaReading, now: number): ProviderRateLimits {
  if (reading.noUsageYet) {
    const base = antigravityNoUsageYetReading(now, 'cli')
    return {
      ...base,
      usageMetadata: {
        ...base.usageMetadata,
        credentialSource: ANTIGRAVITY_CLI_FALLBACK_CREDENTIAL_SOURCE
      }
    }
  }
  return {
    provider: 'antigravity',
    session: reading.session,
    weekly: reading.weekly,
    buckets: reading.buckets,
    ...(reading.planType ? { planType: reading.planType } : {}),
    updatedAt: now,
    error: null,
    status: 'ok',
    usageMetadata: {
      source: 'cli',
      attemptedSources: ['cli'],
      lastSuccessfulSource: 'cli',
      credentialSource: ANTIGRAVITY_CLI_FALLBACK_CREDENTIAL_SOURCE,
      ...(reading.email ? { account: { id: null, email: reading.email } } : {})
    }
  }
}

/**
 * Fallback quota reader using `agy usage --output-format json` (1.5.22+).
 * Returns null when throttled, when `agy` is unavailable, or when `agy < 1.5.22`,
 * allowing the caller to preserve the last good reading without spawning a prompt.
 */
export async function fetchAntigravityCliUsageFallback(
  options: FetchAntigravityCliFallbackOptions = {}
): Promise<ProviderRateLimits | null> {
  const now = options.now ?? Date.now
  const force = options.force === true
  options.signal?.throwIfAborted()

  if (!canAttemptAntigravityCliFallback(now(), force)) {
    return null
  }

  const run = options.runCommand ?? runProcess
  const resolve = options.resolveCommand ?? resolveCommandOnLocalPath
  const resolveEnvironment = options.resolveEnvironment ?? (() => hostShellEnvironment())
  const statBinary = options.statBinary ?? defaultStatBinary

  let env: NodeJS.ProcessEnv
  try {
    env = { ...(await resolveEnvironment()), ...ANTIGRAVITY_CLI_ENV }
  } catch {
    env = { ...process.env, ...ANTIGRAVITY_CLI_ENV }
  }
  options.signal?.throwIfAborted()

  const program = await resolve(TUI_AGENT_CONFIG.antigravity.detectCmd, {
    platform: options.platform ?? process.platform,
    env
  })
  options.signal?.throwIfAborted()
  if (!program) {
    return null
  }

  let cwd = (options.resolveCwd ?? resolveHiddenProbeCwd)()
  const runAgy = (args: readonly string[], timeoutMs: number) =>
    withHiddenProbeCwdRecovery(
      cwd,
      (probeCwd) => {
        cwd = probeCwd ?? cwd
        return run({
          program,
          args,
          env,
          cwd,
          timeoutMs,
          maxOutputBytes: ANTIGRAVITY_CLI_USAGE_MAX_OUTPUT_BYTES,
          signal: options.signal
        })
      },
      { signal: options.signal }
    )

  const binaryStat = await statBinary(program)
  const cached = versionCache.get(program)
  const cacheHit =
    cached !== undefined &&
    cached.mtimeMs === binaryStat.mtimeMs &&
    cached.size === binaryStat.size &&
    (binaryStat.mtimeMs !== null || now() - cached.checkedAt < VERSION_CACHE_FALLBACK_TTL_MS)

  let detectedVersion: string | null
  if (cacheHit) {
    detectedVersion = cached.version
  } else {
    let versionResult: Awaited<ReturnType<typeof runProcess>>
    try {
      versionResult = await runAgy(ANTIGRAVITY_CLI_VERSION_ARGS, ANTIGRAVITY_CLI_VERSION_TIMEOUT_MS)
    } catch {
      options.signal?.throwIfAborted()
      return null
    }
    options.signal?.throwIfAborted()
    if (versionResult.timedOut) {
      return null
    }
    detectedVersion = parseCliVersion(versionResult.stdout || versionResult.stderr)
    versionCache.set(program, {
      mtimeMs: binaryStat.mtimeMs,
      size: binaryStat.size,
      version: detectedVersion,
      checkedAt: now()
    })
  }

  if (!isAgyUsageSubcommandSupported(detectedVersion)) {
    return null
  }

  lastFallbackAttemptAtMs = now()

  let usageResult: Awaited<ReturnType<typeof runProcess>>
  try {
    usageResult = await runAgy(ANTIGRAVITY_CLI_USAGE_ARGS, ANTIGRAVITY_CLI_USAGE_TIMEOUT_MS)
  } catch (error) {
    options.signal?.throwIfAborted()
    const detail = formatAgyCliErrorForDisplay(
      error instanceof Error ? error.message : String(error)
    )
    return buildCliFailure(
      'error',
      'cli-unavailable',
      detail
        ? `Antigravity usage is not available. ${detail}`
        : 'Antigravity usage is not available. Could not run agy usage.',
      now()
    )
  }
  options.signal?.throwIfAborted()

  if (usageResult.timedOut) {
    return buildCliFailure(
      'error',
      'network',
      'Antigravity usage timed out waiting for `agy usage`.',
      now()
    )
  }

  const { reading, envelopeError } = parseAntigravityCliUsageStdout(usageResult.stdout)
  if (reading) {
    return buildCliOkResult(reading, now())
  }

  const combined = `${usageResult.stdout}\n${usageResult.stderr}`
  if (agyCliOutputShowsSignedOut(combined)) {
    return buildCliFailure(
      'unavailable',
      'missing-credentials',
      'Sign in to Antigravity to see usage.',
      now()
    )
  }

  const agyError = formatAgyCliErrorForDisplay(
    envelopeError ?? readAntigravityCliStderrError(usageResult.stderr, usageResult.code !== 0) ?? ''
  )
  if (agyError) {
    return buildCliFailure(
      'error',
      'parse',
      `Antigravity usage is not available. agy reported: ${agyError}`,
      now()
    )
  }

  const exitDetail =
    usageResult.code === 0 || usageResult.code === null ? '' : ` (exit ${usageResult.code})`
  return buildCliFailure(
    'error',
    'parse',
    `Antigravity usage is not available. The Antigravity CLI did not report a quota${exitDetail}.`,
    now()
  )
}
