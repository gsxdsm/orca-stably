import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readAntigravityStatusLineUsage } from '../../../shared/agent-usage/rate-limits/antigravity-statusline-usage'
import type { AntigravityUsageSource } from '../../../shared/agent-usage/rate-limits/antigravity-usage-source'
import * as fetcher from '../providers/antigravity/antigravity-usage-fetcher'
import { UsageHistoryRecorder } from '../usage-history/usage-history-recorder'
import { RateLimitService } from './rate-limit-service'

const NOW = Date.parse('2026-11-30T19:00:00Z')
const RESET_5H = new Date(NOW + 4 * 60 * 60_000).toISOString()
const RESET_WEEKLY = new Date(NOW + 6 * 24 * 60 * 60_000).toISOString()

describe('RateLimitService Antigravity usage sources', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => vi.useRealTimers())

  it('makes ZERO ACP fetcher calls in statusline-only mode and ingests passive status-line readings into state + history', async () => {
    const fetchSpy = vi.spyOn(fetcher, 'fetchAntigravityRateLimits')
    const service = new RateLimitService()
    const history = new UsageHistoryRecorder(null)
    await history.loaded
    service.setUsageHistoryRecorder(history)
    service.setAntigravityUsageSourceResolver(() => 'statusline')

    const statusLineReading = readAntigravityStatusLineUsage(
      {
        email: 'owner@example.com',
        quota: {
          'gemini-5h': { remaining_fraction: 0.75, reset_time: RESET_5H },
          'gemini-weekly': { remaining_fraction: 0.6, reset_time: RESET_WEEKLY }
        }
      },
      NOW
    )!
    service.ingestLiveAntigravityRateLimits(statusLineReading)

    const state = await service.getState()
    expect(state.antigravity?.status).toBe('ok')
    expect(state.antigravity?.session?.usedPercent).toBe(25)
    expect(state.antigravity?.weekly?.usedPercent).toBe(40)
    expect(state.usageHistory?.['antigravity:session']?.samples).toHaveLength(1)
    expect(state.usageHistory?.['antigravity:weekly']?.samples).toHaveLength(1)

    // Even switching into statusline mode and preparing a refresh must never call the ACP fetcher.
    service.applyAntigravityUsageSourceChange('statusline')
    await service.refreshAntigravity()
    const afterSwitch = await service.getState()
    expect(afterSwitch.antigravity?.weekly?.usedPercent).toBe(40)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('suppresses a disabled meter and discards an in-flight ACP result when policy disables it', async () => {
    class TestRateLimitService extends RateLimitService {
      fetchAntigravity(options?: { force?: boolean }): Promise<void> {
        return this.fetchAntigravityOnly(options)
      }
    }
    const service = new TestRateLimitService()
    let visible = false
    service.setProviderUsagePolicyResolver((provider, { hasPairedViewer }) =>
      provider === 'antigravity' && !visible && !hasPairedViewer ? 'disabled' : 'enabled'
    )

    const reading = readAntigravityStatusLineUsage(
      { quota: { 'gemini-5h': { remaining_fraction: 0.75, reset_time: RESET_5H } } },
      NOW
    )!
    const started = Promise.withResolvers<AbortSignal | undefined>()
    const result = Promise.withResolvers<typeof reading>()
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchAntigravityRateLimits')
      .mockImplementation((options) => {
        started.resolve(options?.signal)
        return result.promise
      })

    try {
      service.ingestLiveAntigravityRateLimits(reading)
      await service.fetchAntigravity({ force: true })
      expect((await service.getState()).antigravity?.status).toBe('unavailable')
      expect(fetchSpy).not.toHaveBeenCalled()

      visible = true
      service.reconcileProviderUsage({ triggerRefresh: false })
      const refresh = service.fetchAntigravity({ force: true })
      const signal = await started.promise
      visible = false
      service.reconcileProviderUsage({ triggerRefresh: false })
      expect(signal?.aborted).toBe(true)
      result.resolve(reading)
      await refresh
      expect((await service.getState()).antigravity?.status).toBe('unavailable')
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('ignores status-line readings in acp-only mode and merges freshest readings in both mode', async () => {
    let mode: AntigravityUsageSource = 'acp'
    const service = new RateLimitService()
    service.setAntigravityUsageSourceResolver(() => mode)

    const liveReading = readAntigravityStatusLineUsage(
      {
        email: 'owner@example.com',
        quota: {
          'gemini-5h': { remaining_fraction: 0.5, reset_time: RESET_5H },
          'gemini-weekly': { remaining_fraction: 0.8, reset_time: RESET_WEEKLY }
        }
      },
      NOW
    )!
    service.ingestLiveAntigravityRateLimits(liveReading)
    expect((await service.getState()).antigravity).toBeNull()

    mode = 'both'
    service.ingestLiveAntigravityRateLimits(liveReading)
    const state = await service.getState()
    expect(state.antigravity?.session?.usedPercent).toBe(50)
    expect(state.antigravity?.weekly?.usedPercent).toBe(20)

    // Switching back to acp-only discards the live-session-only reading.
    mode = 'acp'
    service.applyAntigravityUsageSourceChange('acp')
    expect((await service.getState()).antigravity).toBeNull()
  })

  it('enables CLI fallback under both mode only when no fresh status-line reading exists (or on manual refresh) and never in acp-only mode', async () => {
    class TestRateLimitService extends RateLimitService {
      fetchAntigravity(options?: { force?: boolean }): Promise<void> {
        return this.fetchAntigravityOnly(options)
      }
    }
    let mode: AntigravityUsageSource = 'both'
    const service = new TestRateLimitService()
    service.setAntigravityUsageSourceResolver(() => mode)

    const seen: { allowCliFallback?: boolean; force?: boolean }[] = []
    const fetchSpy = vi
      .spyOn(fetcher, 'fetchAntigravityRateLimits')
      .mockImplementation(async (options) => {
        seen.push({ allowCliFallback: options?.allowCliFallback, force: options?.force })
        return {
          provider: 'antigravity',
          session: null,
          weekly: null,
          updatedAt: Date.now(),
          error: 'unavailable',
          status: 'unavailable',
          usageMetadata: {
            source: 'cli',
            attemptedSources: ['cli'],
            failureKind: 'cli-unavailable'
          }
        }
      })

    try {
      // Both mode, no status-line reading: automated fetch allows CLI fallback.
      await service.fetchAntigravity({ force: false })
      expect(seen.at(-1)).toEqual({ allowCliFallback: true, force: false })

      // Ingest a fresh status-line reading: automated fetch skips CLI fallback.
      const freshStatusLine = readAntigravityStatusLineUsage(
        {
          quota: {
            'gemini-5h': { remaining_fraction: 0.8, reset_time: RESET_5H },
            'gemini-weekly': { remaining_fraction: 0.9, reset_time: RESET_WEEKLY }
          }
        },
        NOW
      )!
      service.ingestLiveAntigravityRateLimits(freshStatusLine)
      vi.setSystemTime(NOW + 5 * 60_000)
      await service.fetchAntigravity({ force: false })
      expect(seen.at(-1)).toEqual({ allowCliFallback: false, force: false })

      // Explicit manual refresh still allows CLI fallback in both mode.
      await service.refreshAntigravity()
      expect(seen.at(-1)).toEqual({ allowCliFallback: true, force: true })

      // In acp-only mode, CLI fallback is never allowed, even on manual refresh.
      mode = 'acp'
      service.applyAntigravityUsageSourceChange('acp')
      await service.refreshAntigravity()
      expect(seen.at(-1)).toEqual({ allowCliFallback: false, force: true })
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
