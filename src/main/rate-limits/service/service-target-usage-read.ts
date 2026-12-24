/* eslint-disable max-lines -- Why: the fork's additions sit beside upstream's in this owner after the upstream merge. */
import type { InternalRateLimitState } from './service-types'
import { localAccountRuntimeTargetKey } from '../../../shared/agent-accounts/local-account-runtime'
import {
  mergeRestoredUsageLastGood,
  type UsageLastGoodStore
} from '../usage-last-good/usage-last-good-store'
import { usageReadError } from './target-usage-read-error'
import {
  normalizeCodexAccountSelectionTarget,
  type NormalizedCodexAccountSelectionTarget
} from '../../../shared/agent-accounts/codex/codex-selection-lane'
import {
  normalizeClaudeAccountSelectionTarget,
  type NormalizedClaudeAccountSelectionTarget
} from '../../claude-accounts/selection/runtime-selection'
import type {
  AntigravityTargetUsageRead,
  ClaudeRateLimitResetResult,
  ProviderRateLimits,
  RateLimitRuntimeTarget,
  RuntimeTargetUsageProvider,
  RuntimeTargetUsageRead,
  TargetUsageReadProvider,
  UseClaudeResetGrantRequest
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import {
  antigravityTargetUsageReadError,
  executeAntigravityTargetUsageRead,
  raceDeadline,
  resolveNormalizedAntigravityTargetKey
} from './antigravity-target-usage-read'
import { hostSystemDefaultUsageId } from '../../../shared/agent-accounts/host-system-default-usage'
import { RateLimitServiceAccountRefresh } from './service-account-refresh'

// Why: a hung WSL probe must not pin the renderer's owner usage read forever.
const TARGET_USAGE_READ_TIMEOUT_MS = 30_000
const ANTIGRAVITY_TARGET_KEY_RESOLVE_TIMEOUT_MS = 10_000

const PROVIDERS: readonly TargetUsageReadProvider[] = ['claude', 'codex', 'copilot']

type ProviderRead = { reading: ProviderRateLimits | null; readingAccountId?: string | null }

export abstract class RateLimitServiceTargetUsageRead extends RateLimitServiceAccountRefresh {
  protected usageLastGood: UsageLastGoodStore | null = null
  /** Set when startup picks a target other than the host default before last-good loads. */
  protected antigravityTargetMoved = false

  /** Shows each provider's persisted last windows until a poll replaces them. Loads well inside
   *  the deferred startup poll; a provider already read by then keeps its own reading. */
  setUsageLastGoodStore(store: UsageLastGoodStore): Promise<void> {
    this.usageLastGood = store
    return store.loaded.then((restored) => {
      const target = localAccountRuntimeTargetKey(this.antigravityFetchTarget)
      const filtered = this.isProviderUsageEnabled('antigravity')
        ? restored
        : { ...restored, antigravity: undefined }
      this.updateState(
        mergeRestoredUsageLastGood(
          this.state,
          filtered,
          store.savedAntigravityTarget,
          target,
          this.antigravityTargetMoved
        )
      )
    })
  }

  protected override updateState(next: InternalRateLimitState): void {
    super.updateState(next)
    this.usageLastGood?.record(next, localAccountRuntimeTargetKey(this.antigravityFetchTarget))
  }
  private selectedHostClaudeAccountIdResolver: (() => string | null) | null = null

  setSelectedHostClaudeAccountIdResolver(resolver: () => string | null): void {
    this.selectedHostClaudeAccountIdResolver = resolver
  }

  async useClaudeResetGrant(
    options: UseClaudeResetGrantRequest
  ): Promise<ClaudeRateLimitResetResult> {
    if (this.publicationStopped || this.claudeResetInFlight) {
      return { outcome: this.publicationStopped ? 'staleOffer' : 'failed' }
    }
    const readSelected = this.selectedHostClaudeAccountIdResolver
    if (!readSelected) {
      return { outcome: 'staleOffer' }
    }
    const generation = this.claudeFetchGeneration
    const controller = this.beginFetchCycle()
    this.claudeResetInFlight = true
    try {
      const { executeClaudeResetGrant } =
        await import('../providers/claude/claude-reset-grant-client')
      const isStopped = (): boolean => this.publicationStopped || controller.signal.aborted
      const isChargedAccountActive = (): boolean =>
        !isStopped() &&
        this.claudeFetchTarget.runtime === 'host' &&
        options.accountId === readSelected()
      const host = { runtime: 'host' as const, wslDistro: null }
      return await executeClaudeResetGrant({
        grantId: options.grantId,
        requestId: options.requestId,
        signal: controller.signal,
        isStale: () => !isChargedAccountActive() || this.claudeFetchGeneration !== generation,
        isStopped,
        isChargedAccountActive,
        resolveAuthPreparation: () => this.claudeAuthPreparationResolver?.(host),
        getCurrentReading: () => this.usageReading('claude'),
        getNetworkProxySettings: () => this.networkProxySettingsResolver?.(),
        refreshClaude: () =>
          isStopped()
            ? Promise.resolve()
            : this.fetchClaudeOnly({ force: true, explicit: true, allowDisabled: true }),
        invalidateChargedAccountCache: () => {
          this.inactiveClaudeAccountsGeneration += 1
          const key = options.accountId ?? hostSystemDefaultUsageId('claude', { runtime: 'host' })
          if (key) {
            this.inactiveClaudeCache.delete(key)
          }
        },
        getState: () => this.getState()
      })
    } finally {
      this.finishFetchCycle(controller)
      this.claudeResetInFlight = false
    }
  }
  /** A WSL distro's selected-account readings; never switches this desktop's fetch target or publishes state (#42644). */
  async readUsageForRuntimeTarget(
    target: RateLimitRuntimeTarget,
    providers: readonly TargetUsageReadProvider[],
    readSelection: () => Record<RuntimeTargetUsageProvider, string | null>,
    explicit = false
  ): Promise<RuntimeTargetUsageRead> {
    // Why: the list arrives over IPC, so only known providers are read.
    const wanted = PROVIDERS.filter((p) => Array.isArray(providers) && providers.includes(p))
    const before = readSelection()
    const signal = AbortSignal.timeout(TARGET_USAGE_READ_TIMEOUT_MS)
    const readOne = (provider: TargetUsageReadProvider): Promise<ProviderRead> =>
      this.readProviderForTarget(provider, target, signal, explicit).catch(
        (error): ProviderRead => ({
          reading: usageReadError(provider, error)
        })
      )
    // Each provider fails alone: one resolver's rejection must not discard the other's reading.
    const reads = await Promise.all(wanted.map(readOne))
    const after = readSelection()
    const result: RuntimeTargetUsageRead = {}
    wanted.forEach((provider, index) => {
      const { reading, readingAccountId } = reads[index]
      // Why: the resolver's own account wins; otherwise only an unchanged selection proves whose reading it is.
      const accountId =
        readingAccountId !== undefined
          ? readingAccountId
          : provider === 'copilot'
            ? null
            : before[provider] === after[provider]
              ? after[provider]
              : undefined
      if (accountId !== undefined) {
        result[provider] = { accountId, reading }
      }
    })
    return result
  }

  private async readProviderForTarget(
    provider: TargetUsageReadProvider,
    target: RateLimitRuntimeTarget,
    signal: AbortSignal,
    explicit: boolean
  ): Promise<ProviderRead> {
    // Why: off Windows there is no WSL route, and the resolvers would fall back to the host's account.
    if (target.runtime === 'wsl' && process.platform !== 'win32') {
      throw new Error('WSL is not available on this device.')
    }
    const providerSignal = this.providerUsageAbortSignal(provider)
    const isBlocked = (): boolean =>
      providerSignal.aborted || (!explicit && !this.isProviderUsageEnabled(provider))
    if (isBlocked()) {
      return { reading: null }
    }
    if (provider === 'copilot') {
      const combinedSignal = AbortSignal.any([signal, providerSignal])
      const { readCopilotUsageForTarget } = await import('../providers/copilot/copilot-wsl-usage')
      if (isBlocked()) {
        return { reading: null, readingAccountId: null }
      }
      let reading: ProviderRateLimits | null
      try {
        // The deadline must cover the WSL running-state check as well as the distro/gh read.
        reading =
          (await raceDeadline(readCopilotUsageForTarget(target, combinedSignal), combinedSignal)) ??
          null
      } catch (error) {
        if (providerSignal.aborted) {
          return { reading: null, readingAccountId: null }
        }
        throw error
      }
      // Why null: Copilot has no Orca-managed accounts, so its reading is the target's System default.
      return { reading: isBlocked() ? null : reading, readingAccountId: null }
    }
    return provider === 'claude'
      ? this.readClaudeUsageForTarget(
          normalizeClaudeAccountSelectionTarget(target),
          signal,
          isBlocked,
          explicit
        )
      : this.readCodexUsageForTarget(
          normalizeCodexAccountSelectionTarget(target),
          signal,
          isBlocked
        )
  }

  private async readClaudeUsageForTarget(
    target: NormalizedClaudeAccountSelectionTarget,
    signal: AbortSignal,
    isBlocked: () => boolean,
    explicit: boolean
  ): Promise<ProviderRead> {
    // Why null: live statusline data belongs to the desktop's own fetch target, not this read's.
    if (!this.isClaudeOAuthUsageEnabled()) {
      return { reading: null }
    }
    const providerSignal = this.providerUsageAbortSignal('claude')
    const combinedSignal = AbortSignal.any([signal, providerSignal])
    const loaded = await Promise.all([
      raceDeadline(this.claudeAuthPreparationResolver?.(target), combinedSignal),
      import('../providers/claude/claude-active-usage-fetch')
    ]).catch((error: unknown) => (providerSignal.aborted ? null : Promise.reject(error)))
    if (!loaded || isBlocked() || !this.isClaudeOAuthUsageEnabled()) {
      return { reading: null }
    }
    const [preparation, { fetchActiveClaudeRateLimits }] = loaded
    const reading = await fetchActiveClaudeRateLimits({
      authPreparation: preparation,
      allowPtyFallback: this.shouldAllowClaudePtyFallback(preparation),
      allowUsagePanelSupplement: this.shouldAllowClaudeUsagePanelSupplement(),
      networkProxySettings: this.networkProxySettingsResolver?.(),
      explicit,
      signal: combinedSignal
    })
    if (isBlocked() || !this.isClaudeOAuthUsageEnabled()) {
      return { reading: null }
    }
    return { reading, readingAccountId: preparation?.readingAccount?.accountId }
  }

  private async readCodexUsageForTarget(
    target: NormalizedCodexAccountSelectionTarget,
    signal: AbortSignal,
    isBlocked: () => boolean
  ): Promise<ProviderRead> {
    const providerSignal = this.providerUsageAbortSignal('codex')
    const combinedSignal = AbortSignal.any([signal, providerSignal])
    // The deadline must cover the WSL probes, not just the fetch: raceDeadline rejects a hung one.
    let home: Awaited<ReturnType<typeof this.resolveCodexHome>> | undefined
    try {
      home = await raceDeadline(this.resolveCodexHome(target), combinedSignal)
    } catch (error) {
      if (providerSignal.aborted) {
        return { reading: null }
      }
      throw error
    }
    if (isBlocked()) {
      return { reading: null }
    }
    if (!home) {
      throw new Error('Codex home probe timed out')
    }
    // Why null: a stopped distro must not be booted by an owner usage read.
    if (home.skip) {
      return { reading: null }
    }
    const readingAccountId = home.readingAccount?.accountId
    const missingWslHome = home.homePath ? null : this.getMissingWslCodexHomeResult(target)
    if (missingWslHome) {
      return { reading: missingWslHome, readingAccountId }
    }
    const { fetchCodexRateLimits } = await import('../providers/codex/codex-fetcher')
    if (isBlocked()) {
      return { reading: null }
    }
    const reading = await fetchCodexRateLimits({
      codexHomePath: home.homePath,
      readingAccount: home.readingAccount,
      networkProxySettings: this.networkProxySettingsResolver?.(),
      signal: combinedSignal
    })
    if (isBlocked()) {
      return { reading: null }
    }
    return { reading, readingAccountId }
  }

  /** A WSL distro's Antigravity reading on its own lane; never switches this desktop's fetch target or publishes state. */
  async readAntigravityUsageForTarget(
    target: RateLimitRuntimeTarget,
    explicit = false
  ): Promise<AntigravityTargetUsageRead> {
    if (target.runtime === 'wsl' && process.platform !== 'win32') {
      return {
        reading: antigravityTargetUsageReadError(new Error('WSL is not available on this device.')),
        accounts: []
      }
    }
    const providerSignal = this.providerUsageAbortSignal('antigravity')
    const isStoppedOrDisabled = (): boolean =>
      this.publicationStopped ||
      providerSignal.aborted ||
      !this.isProviderUsageEnabled('antigravity')
    if (isStoppedOrDisabled()) {
      return { reading: null, accounts: [] }
    }
    const resolveSignal = AbortSignal.any([
      AbortSignal.timeout(ANTIGRAVITY_TARGET_KEY_RESOLVE_TIMEOUT_MS),
      providerSignal
    ])
    const targetKey = await resolveNormalizedAntigravityTargetKey(target, resolveSignal)
    if (isStoppedOrDisabled()) {
      return { reading: null, accounts: [] }
    }
    return this.antigravityTargetUsageReads.run(targetKey, explicit, (flightSignal) =>
      executeAntigravityTargetUsageRead(
        {
          target,
          targetKey,
          explicit,
          providerSignal,
          isStoppedOrDisabled,
          getLiveFetchTarget: () => this.antigravityFetchTarget,
          getLiveGeneration: () => this.antigravityFetchGeneration,
          isLiveLaneFetching: () => this.isAntigravityFetching,
          waitForLiveLaneIdle: () => this.waitForAntigravityFetchIdle(),
          shouldRefreshLiveLaneNow: () =>
            !this.shouldSkipAutomatedFetch('antigravity', this.state.antigravity) &&
            this.shouldRefreshAntigravityNow(Date.now()),
          fetchLiveLane: (force) => this.fetchAntigravityOnly({ force, allowDisabled: false }),
          readLiveLaneSnapshot: () => ({
            reading: this.state.antigravity,
            accounts: this.antigravityAccounts
          }),
          recorder: this.antigravityAccountUsageRecorder,
          networkProxySettings: this.networkProxySettingsResolver?.()
        },
        flightSignal
      )
    )
  }
}
