import type {
  ProviderRateLimits,
  RateLimitRuntimeTarget
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  antigravityUsageReadsAcp,
  antigravityUsageReadsStatusLine,
  normalizeAntigravityUsageSource,
  pickFresherAntigravityReading,
  type AntigravityUsageSource
} from '../../../shared/agent-usage/rate-limits/antigravity-usage-source'
import type {
  AntigravityAccountUsageRecorder,
  AntigravityUsageReadStart
} from '../providers/antigravity/antigravity-account-usage'
import { localAccountRuntimeTargetKey } from '../../../shared/agent-accounts/local-account-runtime'
import { providerDisabledUsageSnapshot } from './disabled-usage-snapshot'
import { fetchAntigravityReadingForTarget } from './antigravity-reading-fetch'
import { RateLimitServiceFetchPolicy } from './service-fetch-policy'
import type { AntigravityUsageSourceResolver } from './service-types'
import {
  hasKnownProvenanceChange,
  hasUsageWindows,
  withoutResetWindows
} from './service-result-policy'

type AntigravityAccountRead = AntigravityUsageReadStart & { target: RateLimitRuntimeTarget }

export abstract class RateLimitServiceAntigravityAccounts extends RateLimitServiceFetchPolicy {
  setAntigravityUsageSourceResolver(resolver: AntigravityUsageSourceResolver): void {
    this.antigravityUsageSourceResolver = resolver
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
    if (live && hasUsageWindows(live)) {
      const current = this.state.antigravity
        ? withoutResetWindows(this.state.antigravity, now)
        : null
      this.updateState({
        ...this.state,
        antigravity:
          pickFresherAntigravityReading(
            current && hasUsageWindows(current) ? current : null,
            live,
            now
          ) ?? live
      })
    }
  }

  setAntigravityAccountUsageRecorder(recorder: AntigravityAccountUsageRecorder): void {
    this.antigravityAccountUsageRecorder = recorder
  }

  discardAntigravityUsage(): void {
    this.abortAntigravityUsageFetch()
    this.antigravityFetchGeneration += 1
    this.activeFailureStreakByProvider.antigravity = 0
    this.providerUsageGate.clearSuspendedReading('antigravity')
    this.liveAntigravityUsage = null
    this.antigravityAccounts = []
    const nextAntigravity = this.isProviderUsageEnabled('antigravity')
      ? null
      : providerDisabledUsageSnapshot('antigravity')
    if (this.state.antigravity !== nextAntigravity) {
      this.updateState({ ...this.state, antigravity: nextAntigravity })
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
    if (current && hasUsageWindows(current)) {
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
        priorLive && hasUsageWindows(priorLive) ? priorLive : null,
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
            previousCurrent && hasUsageWindows(previousCurrent) ? previousCurrent : null,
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
    const generation = this.antigravityFetchGeneration
    void recorder
      .begin(target)
      .then(async (read) => {
        if (!read?.login || generation !== this.antigravityFetchGeneration) {
          return
        }
        const incomingEmail = merged.usageMetadata?.account?.email?.trim().toLowerCase()
        const loginEmail = read.login.email?.trim().toLowerCase()
        if (incomingEmail && loginEmail && incomingEmail !== loginEmail) {
          return
        }
        const finish = await recorder.finish(target, read.login, merged)
        if (finish.switched || generation !== this.antigravityFetchGeneration) {
          return
        }
        this.antigravityAccounts = finish.accounts
        if (this.state.antigravity === merged) {
          this.updateState({
            ...this.state,
            antigravity: {
              ...merged,
              usageMetadata: { ...merged.usageMetadata, account: finish.account }
            }
          })
        }
      })
      .catch(() => {})
  }

  protected async runFetchAntigravityOnlyCycle(
    signal: AbortSignal,
    options?: { force?: boolean; allowDisabled?: boolean }
  ): Promise<void> {
    if (signal.aborted) {
      return
    }
    const allowDisabled = options?.allowDisabled === true
    if (!allowDisabled && !this.isProviderUsageEnabled('antigravity')) {
      const disabled = providerDisabledUsageSnapshot('antigravity')
      if (this.state.antigravity !== disabled) {
        this.updateState({ ...this.state, antigravity: disabled })
      }
      return
    }
    const antigravitySignal = allowDisabled
      ? signal
      : AbortSignal.any([signal, this.providerUsageAbortSignal('antigravity')])
    const source = this.getAntigravityUsageSource()
    if (!antigravityUsageReadsAcp(source)) {
      this.updateState({ ...this.state, antigravity: this.antigravityUsageWithoutAcp() })
      return
    }
    const previous = this.state.antigravity
    if (!options?.force && this.shouldSkipAutomatedFetch('antigravity', previous)) {
      return
    }
    const recorder = this.antigravityAccountUsageRecorder
    const read = recorder
      ? await this.beginAntigravityAccountRead(recorder, antigravitySignal)
      : null
    if (
      antigravitySignal.aborted ||
      (!allowDisabled && !this.isProviderUsageEnabled('antigravity')) ||
      source !== this.getAntigravityUsageSource()
    ) {
      return
    }
    const generation = this.antigravityFetchGeneration
    const target = this.antigravityFetchTarget
    const targetKey = localAccountRuntimeTargetKey(target)
    const isStillValid = (): boolean =>
      !antigravitySignal.aborted &&
      (allowDisabled || this.isProviderUsageEnabled('antigravity')) &&
      generation === this.antigravityFetchGeneration &&
      localAccountRuntimeTargetKey(this.antigravityFetchTarget) === targetKey
    // Account discovery may have invalidated the earlier reading.
    const current = this.state.antigravity
    this.antigravityFetchStartedAt = Date.now()
    this.updateState({
      ...this.state,
      antigravity: this.withFetchingStatus(current, 'antigravity')
    })
    const fresh = await fetchAntigravityReadingForTarget({
      signal: antigravitySignal,
      target,
      targetKey,
      previous: current,
      networkProxySettings: this.networkProxySettingsResolver?.(),
      isStillValid
    })
    if (!fresh || !isStillValid()) {
      return
    }
    const reading =
      fresh === current ? fresh : await this.attributeAntigravityReading(read, generation, fresh)
    if (!isStillValid()) {
      return
    }
    this.trackActiveFailureStreak('antigravity', reading)
    const applied = hasKnownProvenanceChange(current, reading)
      ? reading
      : this.applyStalePolicy(reading, current)
    const live = antigravityUsageReadsStatusLine(source) ? this.liveAntigravityUsage : null
    const now = Date.now()
    const liveCurrent = live ? withoutResetWindows(live, now) : null
    const next =
      liveCurrent && hasUsageWindows(liveCurrent)
        ? (pickFresherAntigravityReading(liveCurrent, applied, now) ?? applied)
        : applied
    this.updateState({ ...this.state, antigravity: next })
  }

  protected async beginAntigravityAccountRead(
    recorder: AntigravityAccountUsageRecorder,
    signal: AbortSignal
  ): Promise<AntigravityAccountRead | null> {
    const target = this.antigravityFetchTarget
    try {
      const read = await recorder.begin(target)
      if (signal.aborted || target !== this.antigravityFetchTarget) {
        // Retargeted mid-read: these accounts belong to the previous runtime.
        return null
      }
      this.antigravityAccounts = read?.accounts ?? []
      return read && { ...read, target }
    } catch {
      // Unverifiable identity leaves the live reading unattributed, as before accounts existed.
      return null
    }
  }

  protected async attributeAntigravityReading(
    read: AntigravityAccountRead | null,
    generation: number,
    limits: ProviderRateLimits
  ): Promise<ProviderRateLimits> {
    const recorder = this.antigravityAccountUsageRecorder
    if (!read?.login || !recorder) {
      return limits
    }
    let finish
    try {
      finish = await recorder.finish(read.target, read.login, limits)
    } catch {
      return limits
    }
    if (generation !== this.antigravityFetchGeneration) {
      return limits
    }
    if (finish.switched) {
      // The reading may belong to either login, so drop it rather than misattribute it.
      this.antigravityFetchGeneration += 1
      this.updateState({ ...this.state, antigravity: null })
      return limits
    }
    this.antigravityAccounts = finish.accounts
    return { ...limits, usageMetadata: { ...limits.usageMetadata, account: finish.account } }
  }
}
