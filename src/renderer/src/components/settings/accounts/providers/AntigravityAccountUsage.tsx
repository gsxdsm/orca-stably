import { RefreshCw } from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { ProviderRateLimits } from '../../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { formatTimeAgo } from '../../../status-bar/usage/provider-usage-labels'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../ui/tooltip'
import { Button } from '../../../ui/button'

// agy reports one rolling 5-hour quota per model; the reading is its most-used model.
function formatUsageReading(usage: ProviderRateLimits): string {
  return usage.session ? `5h ${Math.round(usage.session.usedPercent)}%` : '—'
}

export function AntigravityAccountUsageButton({
  reading,
  busy,
  refresh
}: {
  reading?: ProviderRateLimits | null
  busy: boolean
  refresh: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          aria-label={
            reading && !reading.error
              ? t('accounts.antigravity.usageWithReading', 'Refresh usage ({{reading}})', {
                  reading: formatUsageReading(reading)
                })
              : t('accounts.antigravity.usage', 'Refresh usage')
          }
          disabled={busy}
          onClick={refresh}
        >
          <RefreshCw />
          {reading && !reading.error
            ? formatUsageReading(reading)
            : t('accounts.antigravity.usage', 'Refresh usage')}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {t('accounts.antigravity.usage', 'Refresh usage')}
      </TooltipContent>
    </Tooltip>
  )
}

export function describeSavedAntigravityUsage(
  reading: ProviderRateLimits | null | undefined,
  active: boolean,
  t: Translate
): string | null {
  if (reading === undefined) {
    return null
  }
  if (reading === null) {
    return t('accounts.antigravity.noReading', 'Usage unknown: not read yet')
  }
  const time = formatTimeAgo(reading.updatedAt, t)
  return active
    ? t('accounts.antigravity.readAt', 'Read {{time}}', { time })
    : t('accounts.antigravity.lastReading', '{{reading}} · Read {{time}}', {
        reading: formatUsageReading(reading),
        time
      })
}
