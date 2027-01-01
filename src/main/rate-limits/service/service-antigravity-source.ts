import { localAccountRuntimeTargetKey } from '../../../shared/agent-accounts/local-account-runtime'
import { hasUsageData } from '../../../shared/agent-usage/display/usage-provider-windows'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  antigravityUsageReadsStatusLine,
  normalizeAntigravityUsageSource,
  pickFresherAntigravityReading,
  type AntigravityUsageSource
} from '../../../shared/agent-usage/rate-limits/antigravity-usage-source'
import type { ActiveReadings } from './active-readings'
import { stampAttributedAntigravityReading } from './antigravity-reading-fetch'
import type { AntigravityUsageAccounts } from './antigravity-usage-accounts'
import type { FailureBackoff } from './failure-backoff'
import type { ProviderUsageGate } from './provider-usage-gate'
import { withoutResetWindows } from './service-result-policy'
import type { AntigravityUsageSourceResolver } from './service-types'

/** Owns the Antigravity usage source mode (ACP / status-line / both) and passive live readings. */
export class AntigravityUsageSourceOwner {
  private resolver: AntigravityUsageSourceResolver | null = null
  liveUsage: ProviderRateLimits | null = null

  constructor(
    private readonly deps: {
      gate: ProviderUsageGate
      readings: ActiveReadings
      backoff: FailureBackoff
      accounts: AntigravityUsageAccounts
      push: () => void
    }
  ) {}

  setResolver(resolver: AntigravityUsageSourceResolver): void {
    this.resolver = resolver
  }

  clearLiveUsage(): void {
    this.liveUsage = null
  }

  getSource(): AntigravityUsageSource {
    return normalizeAntigravityUsageSource(this.resolver?.())
  }

  invalidateCredentialState(): void {
    this.deps.accounts.generation += 1
    this.liveUsage = null
    this.deps.readings.set('antigravity', null)
  }

  applySourceChange(source: AntigravityUsageSource): void {
    const { gate, readings, backoff, accounts } = this.deps
    if (!gate.isEnabled('antigravity')) {
      return
    }
    accounts.generation += 1
    backoff.streaks.antigravity = 0
    if (source === 'statusline') {
      readings.set('antigravity', this.usageWithoutAcp())
      return
    }
    if (source === 'acp') {
      this.liveUsage = null
      if (readings.current.antigravity?.usageMetadata?.source === 'live-session') {
        readings.set('antigravity', null)
      }
      return
    }
    const now = Date.now()
    const live = this.liveUsage ? withoutResetWindows(this.liveUsage, now) : null
    if (live && hasUsageData(live)) {
      const current = readings.current.antigravity
        ? withoutResetWindows(readings.current.antigravity, now)
        : null
      readings.set(
        'antigravity',
        pickFresherAntigravityReading(
          current && hasUsageData(current) ? current : null,
          live,
          now
        ) ?? live
      )
    }
  }

  usageWithoutAcp(now: number = Date.now()): ProviderRateLimits {
    const candidate =
      this.liveUsage ??
      (this.deps.readings.current.antigravity?.usageMetadata?.source === 'live-session'
        ? this.deps.readings.current.antigravity
        : null)
    const current = candidate ? withoutResetWindows(candidate, now) : null
    if (current && hasUsageData(current)) {
      return current
    }
    return {
      provider: 'antigravity',
      session: null,
      weekly: null,
      updatedAt: now,
      error: 'Waiting for an interactive agy terminal to report usage via status line.',
      status: 'unavailable',
      usageMetadata: {
        source: 'live-session',
        attemptedSources: ['live-session'],
        failureKind: 'cli-unavailable'
      }
    }
  }

  ingestLiveRateLimits(reading: ProviderRateLimits): void {
    const { gate, readings, backoff, accounts, push } = this.deps
    const source = this.getSource()
    if (!gate.isEnabled('antigravity') || !antigravityUsageReadsStatusLine(source)) {
      return
    }
    const now = Date.now()
    const priorLive = this.liveUsage ? withoutResetWindows(this.liveUsage, now) : null
    const nextLive =
      pickFresherAntigravityReading(
        priorLive && hasUsageData(priorLive) ? priorLive : null,
        reading,
        now
      ) ?? reading
    this.liveUsage = nextLive
    const previous = readings.current.antigravity
    const previousCurrent = previous ? withoutResetWindows(previous, now) : null
    const merged =
      source === 'statusline'
        ? nextLive
        : (pickFresherAntigravityReading(
            previousCurrent && hasUsageData(previousCurrent) ? previousCurrent : null,
            nextLive,
            now
          ) ?? nextLive)
    backoff.streaks.antigravity = 0
    readings.set('antigravity', merged)
    const recorder = accounts.recorder
    if (!recorder || merged.status !== 'ok') {
      return
    }
    const target = accounts.target
    const targetKey = localAccountRuntimeTargetKey(target)
    const generation = accounts.generation
    void recorder
      .readSnapshot(target)
      .then(async (snapshot) => {
        if (!snapshot.login || !accounts.ownsTarget(generation, targetKey)) {
          return
        }
        const incomingEmail = merged.usageMetadata?.account?.email?.trim().toLowerCase()
        const loginEmail = snapshot.login.email?.trim().toLowerCase()
        if (incomingEmail && loginEmail && incomingEmail !== loginEmail) {
          return
        }
        const finish = await recorder.finish(target, snapshot.login, merged)
        if (!finish || finish.switched || !accounts.ownsTarget(generation, targetKey)) {
          return
        }
        accounts.list = finish.accounts
        if (finish.account && readings.current.antigravity === merged) {
          readings.set(
            'antigravity',
            stampAttributedAntigravityReading(merged, target, finish.account)
          )
        } else {
          push()
        }
      })
      .catch(() => {})
  }
}
