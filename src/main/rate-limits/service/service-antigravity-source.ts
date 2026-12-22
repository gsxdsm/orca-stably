import { localAccountRuntimeTargetKey } from '../../../shared/agent-accounts/local-account-runtime'
import { hasUsageData } from '../../../shared/agent-usage/display/usage-provider-windows'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  antigravityUsageReadsStatusLine,
  normalizeAntigravityUsageSource,
  pickFresherAntigravityReading,
  type AntigravityUsageSource
} from '../../../shared/agent-usage/rate-limits/antigravity-usage-source'
import { stampAttributedAntigravityReading } from './antigravity-reading-fetch'
import { RateLimitServiceFetchPolicy } from './service-fetch-policy'
import type { AntigravityUsageSourceResolver } from './service-types'
import { withoutResetWindows } from './service-result-policy'

export abstract class RateLimitServiceAntigravitySource extends RateLimitServiceFetchPolicy {
  setAntigravityUsageSourceResolver(resolver: AntigravityUsageSourceResolver): void {
    this.antigravityUsageSourceResolver = resolver
  }

  invalidateAntigravityCredentialState(): void {
    this.antigravityFetchGeneration += 1
    this.liveAntigravityUsage = null
    this.updateState({ ...this.state, antigravity: null })
  }

  applyAntigravityUsageSourceChange(source: AntigravityUsageSource): void {
    if (!this.isProviderUsageEnabled('antigravity')) {
      return
    }
    this.antigravityFetchGeneration += 1
    this.activeFailureStreakByProvider.antigravity = 0
    if (source === 'statusline') {
      this.updateState({ ...this.state, antigravity: this.antigravityUsageWithoutAcp() })
      return
    }
    if (source === 'acp') {
      this.liveAntigravityUsage = null
      if (this.state.antigravity?.usageMetadata?.source === 'live-session') {
        this.updateState({ ...this.state, antigravity: null })
      }
      return
    }
    const now = Date.now()
    const live = this.liveAntigravityUsage
      ? withoutResetWindows(this.liveAntigravityUsage, now)
      : null
    if (live && hasUsageData(live)) {
      const current = this.state.antigravity
        ? withoutResetWindows(this.state.antigravity, now)
        : null
      this.updateState({
        ...this.state,
        antigravity:
          pickFresherAntigravityReading(
            current && hasUsageData(current) ? current : null,
            live,
            now
          ) ?? live
      })
    }
  }

  protected getAntigravityUsageSource(): AntigravityUsageSource {
    return normalizeAntigravityUsageSource(this.antigravityUsageSourceResolver?.())
  }

  protected antigravityUsageWithoutAcp(now: number = Date.now()): ProviderRateLimits {
    const candidate =
      this.liveAntigravityUsage ??
      (this.state.antigravity?.usageMetadata?.source === 'live-session'
        ? this.state.antigravity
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

  ingestLiveAntigravityRateLimits(reading: ProviderRateLimits): void {
    const source = this.getAntigravityUsageSource()
    if (!this.isProviderUsageEnabled('antigravity') || !antigravityUsageReadsStatusLine(source)) {
      return
    }
    const now = Date.now()
    const priorLive = this.liveAntigravityUsage
      ? withoutResetWindows(this.liveAntigravityUsage, now)
      : null
    const nextLive =
      pickFresherAntigravityReading(
        priorLive && hasUsageData(priorLive) ? priorLive : null,
        reading,
        now
      ) ?? reading
    this.liveAntigravityUsage = nextLive
    const previous = this.state.antigravity
    const previousCurrent = previous ? withoutResetWindows(previous, now) : null
    const merged =
      source === 'statusline'
        ? nextLive
        : (pickFresherAntigravityReading(
            previousCurrent && hasUsageData(previousCurrent) ? previousCurrent : null,
            nextLive,
            now
          ) ?? nextLive)
    this.activeFailureStreakByProvider.antigravity = 0
    this.updateState({
      ...this.state,
      antigravity: merged
    })
    const recorder = this.antigravityAccountUsageRecorder
    if (!recorder || merged.status !== 'ok') {
      return
    }
    const target = this.antigravityFetchTarget
    const targetKey = localAccountRuntimeTargetKey(target)
    const generation = this.antigravityFetchGeneration
    void recorder
      .readSnapshot(target)
      .then(async (snapshot) => {
        if (
          !snapshot.login ||
          generation !== this.antigravityFetchGeneration ||
          localAccountRuntimeTargetKey(this.antigravityFetchTarget) !== targetKey
        ) {
          return
        }
        const incomingEmail = merged.usageMetadata?.account?.email?.trim().toLowerCase()
        const loginEmail = snapshot.login.email?.trim().toLowerCase()
        if (incomingEmail && loginEmail && incomingEmail !== loginEmail) {
          return
        }
        const finish = await recorder.finish(target, snapshot.login, merged)
        if (
          !finish ||
          finish.switched ||
          generation !== this.antigravityFetchGeneration ||
          localAccountRuntimeTargetKey(this.antigravityFetchTarget) !== targetKey
        ) {
          return
        }
        this.antigravityAccounts = finish.accounts
        if (finish.account && this.state.antigravity === merged) {
          this.updateState({
            ...this.state,
            antigravity: stampAttributedAntigravityReading(merged, target, finish.account)
          })
        } else {
          this.pushToRenderer()
        }
      })
      .catch(() => {})
  }
}
