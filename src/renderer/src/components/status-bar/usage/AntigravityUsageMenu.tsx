import React from 'react'
import { Power } from 'lucide-react'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type {
  AntigravityAccountUsage,
  ProviderRateLimits
} from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { AccountSwitchList } from '../accounts/AccountSwitchList'
import { AccountSwitchRowItem } from '../accounts/AccountSwitchRowItem'
import { InlineUsageBars } from './InlineProviderUsage'
import { ProviderDetailsMenu } from './ProviderDetailsMenu'
import { formatTimeAgo } from './provider-usage-panel'

/** Antigravity details plus each saved account's last verified reading; agy is never switched to read one. */
export function AntigravityUsageMenu({
  antigravity,
  accounts,
  triggerContent,
  onManageAccounts,
  onDisable
}: {
  antigravity: ProviderRateLimits
  accounts?: readonly AntigravityAccountUsage[]
  triggerContent: React.ReactNode
  onManageAccounts: () => void
  onDisable?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ariaLabel = t(
    'auto.components.status.bar.UsageRosterPanel.openDetails',
    'Open usage details'
  )
  const account = antigravity.usageMetadata?.account
  return (
    <ProviderDetailsMenu
      provider={antigravity}
      asSubmenu
      triggerContent={triggerContent}
      ariaLabel={ariaLabel}
      variant={accounts?.length ? 'account' : undefined}
      accountLabel={
        account
          ? (account.email ??
            t('auto.components.status.bar.antigravity.unknownAccount', 'Google account'))
          : undefined
      }
    >
      {accounts?.length ? (
        <AccountSwitchList
          showResetColumn
          heading={t(
            'auto.components.status.bar.antigravity.accounts',
            'Saved Antigravity Accounts'
          )}
        >
          {accounts.map((entry) => (
            <AccountSwitchRowItem
              key={entry.accountId}
              label={
                entry.email ??
                t('auto.components.status.bar.antigravity.unknownAccount', 'Google account')
              }
              detail={
                entry.rateLimits
                  ? t('auto.components.status.bar.antigravity.readAgo', 'Read {{time}}', {
                      time: formatTimeAgo(entry.rateLimits.updatedAt, t)
                    })
                  : t(
                      'auto.components.status.bar.antigravity.notRead',
                      'Usage unknown: not read yet'
                    )
              }
              active={entry.active}
              onSelect={onManageAccounts}
            >
              {entry.rateLimits ? (
                <InlineUsageBars limits={entry.rateLimits} isFetching={false} />
              ) : null}
            </AccountSwitchRowItem>
          ))}
        </AccountSwitchList>
      ) : null}
      <p className="px-2 py-1 text-[11.5px] leading-snug text-muted-foreground">
        {t(
          'antigravity.usage.submenuNote',
          'Not officially supported. Enabled at your discretion.'
        )}
      </p>
      <DropdownMenuSeparator />
      {onDisable ? (
        <DropdownMenuItem onSelect={onDisable}>
          <Power className="size-3.5 text-muted-foreground" />
          {t('antigravity.usage.turnOff', 'Turn off usage')}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem onSelect={onManageAccounts}>
        {t('auto.components.status.bar.StatusBar.75ded02687', 'Manage Accounts…')}
      </DropdownMenuItem>
    </ProviderDetailsMenu>
  )
}
