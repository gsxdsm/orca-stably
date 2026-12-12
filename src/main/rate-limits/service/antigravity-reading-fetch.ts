import {
  localAccountRuntimeTargetKey,
  type LocalAccountRuntimeTarget
} from '../../../shared/agent-accounts/local-account-runtime'
import type { NetworkProxySettings } from '../../../shared/network/network-proxy'
import type {
  AntigravityAccountUsage,
  ProviderRateLimits,
  RateLimitRuntimeTarget
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { AntigravityAccountUsageRecorder } from '../providers/antigravity/antigravity-account-usage'
import type { AntigravityUsageLoginToken } from '../../antigravity/native-account-usage-reading'
import {
  antigravityUsageAllowsCliFallback,
  antigravityUsageReadsStatusLine,
  pickFresherAntigravityReading,
  type AntigravityUsageSource
} from '../../../shared/agent-usage/rate-limits/antigravity-usage-source'
import { ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS } from '../providers/antigravity/antigravity-cli-usage-fallback'
import { hasUsageWindows, withoutResetWindows } from './service-result-policy'

export type AntigravityAccountRead = {
  target: RateLimitRuntimeTarget
  login: AntigravityUsageLoginToken | null
  /** Snapshot generation at read start; an account removal bumps it. */
  snapshotGen: number
}

/** Best-effort outgoing cache seed followed by a quiet snapshot read during an account switch. */
export async function seedAndReadAntigravitySwitchSnapshot(options: {
  recorder: AntigravityAccountUsageRecorder
  target: RateLimitRuntimeTarget
  outgoingId: string | null
  previous: ProviderRateLimits | null
  stillOwnsTarget: () => boolean
}): Promise<AntigravityAccountUsage[] | null> {
  const { recorder, target, outgoingId, previous, stillOwnsTarget } = options
  if (
    outgoingId &&
    previous?.status === 'ok' &&
    previous.usageMetadata?.account?.id === outgoingId
  ) {
    try {
      await recorder.seedCachedUsage(target, outgoingId, previous)
    } catch {
      // Caching is best-effort; still refresh for the new account.
    }
  }
  if (!stillOwnsTarget()) {
    return null
  }
  try {
    const snapshot = await recorder.readSnapshot(target)
    return stillOwnsTarget() ? snapshot.accounts : null
  } catch {
    return null
  }
}

export function mergeAntigravityWithLiveReading(
  source: AntigravityUsageSource,
  liveUsage: ProviderRateLimits | null,
  applied: ProviderRateLimits,
  now: number = Date.now()
): ProviderRateLimits {
  const live =
    antigravityUsageReadsStatusLine(source) && liveUsage
      ? withoutResetWindows(liveUsage, now)
      : null
  return live && hasUsageWindows(live)
    ? (pickFresherAntigravityReading(live, applied, now) ?? applied)
    : applied
}

export function shouldAllowAntigravityCliFallback(options: {
  source: AntigravityUsageSource
  liveUsage: ProviderRateLimits | null
  force: boolean
  now?: number
}): boolean {
  if (!antigravityUsageAllowsCliFallback(options.source)) {
    return false
  }
  if (options.force) {
    return true
  }
  const now = options.now ?? Date.now()
  const live =
    antigravityUsageReadsStatusLine(options.source) && options.liveUsage
      ? withoutResetWindows(options.liveUsage, now)
      : null
  const hasFreshStatusLine =
    live !== null &&
    hasUsageWindows(live) &&
    now - live.updatedAt < ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS
  return !hasFreshStatusLine
}

export function sameAntigravityAccountList(
  left: readonly AntigravityAccountUsage[],
  right: readonly AntigravityAccountUsage[]
): boolean {
  if (left.length !== right.length) {
    return false
  }
  return left.every((entry, index) => {
    const other = right[index]
    return (
      entry.accountId === other.accountId &&
      entry.email === other.email &&
      entry.displayName === other.displayName &&
      entry.active === other.active &&
      entry.selected === other.selected &&
      entry.rateLimits?.updatedAt === other.rateLimits?.updatedAt &&
      entry.rateLimits?.status === other.rateLimits?.status
    )
  })
}

export function stampAttributedAntigravityReading(
  limits: ProviderRateLimits,
  target: RateLimitRuntimeTarget,
  account: { id: string | null; email: string | null }
): ProviderRateLimits {
  const baseProvenance =
    limits.usageMetadata?.authProvenance ?? localAccountRuntimeTargetKey(target)
  const authProvenance = account.id
    ? `${baseProvenance}:account:${account.id}`
    : account.email
      ? `${baseProvenance}:email:${account.email}`
      : baseProvenance
  return {
    ...limits,
    usageMetadata: {
      ...limits.usageMetadata,
      authProvenance,
      account,
      ...(account.id
        ? {
            readingAccount: {
              accountId: account.id,
              runtime: target.runtime,
              wslDistro: target.wslDistro
            }
          }
        : {})
    }
  }
}

export function fetchAntigravityReadingForTarget(options: {
  signal: AbortSignal
  target: LocalAccountRuntimeTarget
  targetKey: string
  previous?: ProviderRateLimits | null
  networkProxySettings?: NetworkProxySettings
  source?: AntigravityUsageSource
  liveUsage?: ProviderRateLimits | null
  force?: boolean
  isStillValid: () => boolean
}): Promise<ProviderRateLimits | null> {
  const allowCliFallback = options.source
    ? shouldAllowAntigravityCliFallback({
        source: options.source,
        liveUsage: options.liveUsage ?? null,
        force: options.force === true
      })
    : false
  return import('../providers/antigravity/antigravity-usage-fetcher')
    .then(({ fetchAntigravityRateLimits }) =>
      options.isStillValid()
        ? fetchAntigravityRateLimits({
            signal: options.signal,
            target: options.target,
            previous: options.previous,
            networkProxySettings: options.networkProxySettings,
            allowCliFallback,
            force: options.force
          })
        : null
    )
    .catch((err): ProviderRateLimits => ({
      provider: 'antigravity',
      session: null,
      weekly: null,
      updatedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Unknown error',
      status: 'error',
      usageMetadata: { authProvenance: options.targetKey }
    }))
}

/** Preserve signed-out provenance across switch refreshes so remote hosts do not flicker hidden. */
export function withSwitchProvenance(
  pending: ProviderRateLimits,
  previous: ProviderRateLimits | null | undefined
): ProviderRateLimits {
  return previous?.usageMetadata?.failureKind === 'missing-credentials'
    ? { ...pending, usageMetadata: { failureKind: 'missing-credentials' } }
    : pending
}
