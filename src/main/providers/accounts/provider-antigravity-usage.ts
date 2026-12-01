import { hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import type { Store } from '../../persistence/loading-store/store'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'
import {
  getAntigravityAccountService,
  setAntigravityNativeCredentialChangeListener
} from '../../antigravity/native-account-host'
import { setAntigravityStatusLineListener } from '../../antigravity/statusline/antigravity-statusline-feed'
import { syncAntigravityStatusLine } from '../../antigravity/statusline/antigravity-statusline-install'
import {
  antigravityUsageReadsAcp,
  antigravityUsageReadsStatusLine,
  normalizeAntigravityUsageSource
} from '../../../shared/agent-usage/rate-limits/antigravity-usage-source'

function syncStatusLine(settings: GlobalSettings): void {
  if (!hasAppEnvironment()) {
    return
  }
  try {
    syncAntigravityStatusLine(
      settings.antigravityUsageEnabled === true &&
        settings.agentStatusHooksEnabled !== false &&
        antigravityUsageReadsStatusLine(
          normalizeAntigravityUsageSource(settings.antigravityUsageSource)
        )
    )
  } catch (error) {
    console.warn('[antigravity] Failed to sync status-line feed:', error)
  }
}

export function registerAntigravityUsage(store: Store, rateLimits: RateLimitService): void {
  rateLimits.setAntigravityUsageEnabledResolver(
    () => store.getSettings().antigravityUsageEnabled === true
  )
  // A hidden meter only scans ports while a paired client watches usage.
  rateLimits.setAntigravityUsageVisibleResolver(() => store.isStatusBarItemEnabled('antigravity'))
  rateLimits.setAntigravityUsageSourceResolver(() =>
    normalizeAntigravityUsageSource(store.getSettings().antigravityUsageSource)
  )
  setAntigravityStatusLineListener((reading) => rateLimits.ingestLiveAntigravityRateLimits(reading))
  setAntigravityNativeCredentialChangeListener(() =>
    rateLimits.invalidateAntigravityCredentialState()
  )
  rateLimits.setAntigravityAccountUsageRecorder({
    begin: async (target) => (await getAntigravityAccountService(target)).beginUsageRead(),
    finish: async (target, login, limits) =>
      (await getAntigravityAccountService(target)).finishUsageRead(login, limits)
  })
  syncStatusLine(store.getSettings())
  store.onSettingsChanged((updates, settings) => {
    const sourceChanged = 'antigravityUsageSource' in updates
    if (
      sourceChanged ||
      'agentStatusHooksEnabled' in updates ||
      'antigravityUsageEnabled' in updates
    ) {
      syncStatusLine(settings)
    }
    if (updates.antigravityUsageEnabled === false) {
      rateLimits.discardAntigravityUsage()
      return
    }
    const source = normalizeAntigravityUsageSource(settings.antigravityUsageSource)
    if (sourceChanged) {
      rateLimits.applyAntigravityUsageSourceChange(source)
    }
    if (
      updates.antigravityUsageEnabled === true ||
      (sourceChanged &&
        settings.antigravityUsageEnabled === true &&
        antigravityUsageReadsAcp(source))
    ) {
      void rateLimits.refreshAntigravity().catch((error: unknown) => {
        console.warn(
          '[rate-limits] Failed to refresh Antigravity usage after settings change:',
          error
        )
      })
    }
  })
}
