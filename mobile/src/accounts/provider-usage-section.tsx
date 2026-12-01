import { Text, View } from 'react-native'
import { TUI_AGENT_DISPLAY_NAMES } from '../../../src/shared/agent-launch/catalog/tui-agent-display-names'
import {
  collectProviderUsageMeters,
  getGrokUsageWindowKey,
  getMeterResetLabel,
  hasRenderableProviderUsage,
  providerUsagePlaceholder,
  readUsageAuthProvenance,
  type MobileUsageProviderId,
  type UsageMeter
} from './usage/provider-usage-meters'
import type { AccountsSnapshot } from './accounts-snapshot'
import { UsageBar } from './usage/UsageBar'
import { MiniMaxIcon, OpenCodeGoIcon } from '../components/icons/AgentIcons'
import { MobileAgentIcon } from '../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { spacing, typography, radii } from '../theme/mobile-theme'

const PROVIDER_COPY = {
  gemini: { headingKey: 'accounts.screen.gemini', heading: 'Gemini' },
  opencodeGo: { headingKey: 'accounts.screen.opencodeGo', heading: 'OpenCode Go' },
  minimax: { headingKey: 'accounts.screen.minimax', heading: 'MiniMax' },
  grok: { headingKey: 'accounts.screen.grok', heading: 'Grok' },
  cursor: { headingKey: 'accounts.screen.cursor', heading: 'Cursor' },
  zcode: { headingKey: 'accounts.screen.zcodePlan', heading: 'GLM Coding Plan' }
} as const

export function ProviderUsageSection({
  provider,
  snapshot,
  now
}: {
  provider: MobileUsageProviderId
  snapshot: AccountsSnapshot
  now: number
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  if (!hasRenderableProviderUsage(snapshot, provider)) {
    return null
  }
  const limits = snapshot.rateLimits[provider] ?? null
  const collected = collectProviderUsageMeters(provider, limits)
  const meters = collected.length > 0 ? collected : [providerUsagePlaceholder(provider, limits)]
  const heading =
    provider === 'antigravity'
      ? TUI_AGENT_DISPLAY_NAMES.antigravity
      : t(PROVIDER_COPY[provider].headingKey, PROVIDER_COPY[provider].heading)
  const provenance = readUsageAuthProvenance(limits)
  const grokWindow = provider === 'grok' ? getGrokUsageWindowKey(limits) : null
  const grokHasWindow = grokWindow != null && limits?.[grokWindow] != null
  const headline =
    provider !== 'grok'
      ? null
      : !grokHasWindow
        ? t('accounts.screen.grokUsage', 'Usage')
        : grokWindow === 'monthly'
          ? t('accounts.screen.grokMonthlyUsage', 'Monthly usage')
          : t('accounts.screen.grokWeeklyCredits', 'Weekly credits')
  const subtitle =
    provenance ??
    (provider === 'grok' && grokHasWindow
      ? grokWindow === 'monthly'
        ? t('accounts.screen.grokMonthlyHint', 'Included monthly usage for this Grok account.')
        : t(
            'accounts.screen.grokWeeklyHint',
            'Weekly credits from the Grok CLI sign-in on this host.'
          )
      : null)

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <ProviderIcon provider={provider} />
        <Text style={styles.sectionHeading}>{heading}</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.rowMain}>
            {headline ? <Text style={styles.rowTitle}>{headline}</Text> : null}
            {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
            <UsageMeterList meters={meters} now={now} />
            {limits?.error ? (
              <Text style={styles.errorText} numberOfLines={3}>
                {limits.error}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  )
}

function UsageMeterList({ meters, now }: { meters: UsageMeter[]; now: number }) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <View style={styles.usageStack}>
      {meters.map((meter) => {
        const title = meterTitle(t, meter.title)
        return (
          <View key={meter.key}>
            {title ? (
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            <UsageBar
              label={meter.chip}
              labelWidth={meter.chip ? 22 : 0}
              usedPercent={meter.usedPercent}
              unavailable={meter.unavailable}
              loading={meter.loading}
              resetText={getMeterResetLabel(meter, now)}
            />
          </View>
        )
      })}
    </View>
  )
}

function meterTitle(
  t: (key: string, fallback: string) => string,
  title: string | null
): string | null {
  if (title === 'Plan') {
    return t('accounts.screen.planTotal', 'Plan')
  }
  if (title === 'MCP monthly') {
    return t('accounts.screen.mcpMonthly', 'MCP monthly')
  }
  if (title === 'Fable') {
    return t('accounts.screen.fable', 'Fable')
  }
  return title
}

function ProviderIcon({ provider }: { provider: MobileUsageProviderId }) {
  if (provider === 'opencodeGo') {
    return <OpenCodeGoIcon size={14} />
  }
  if (provider === 'minimax') {
    return <MiniMaxIcon size={14} />
  }
  return <MobileAgentIcon agentId={provider} size={14} />
}

const stylesSheet = themedStyleSheet((colors) => ({
  section: {
    marginBottom: spacing.xl
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm
  },
  sectionHeading: {
    fontSize: typography.metaSize,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  card: {
    backgroundColor: colors.bgPanel,
    borderRadius: radii.surface,
    overflow: 'hidden'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md + 2
  },
  rowMain: {
    flex: 1,
    gap: 4
  },
  rowTitle: {
    fontSize: typography.bodySize,
    fontWeight: '500',
    color: colors.textPrimary
  },
  rowSubtitle: {
    fontSize: typography.metaSize,
    color: colors.textSecondary
  },
  errorText: {
    fontSize: typography.metaSize,
    color: colors.statusRed
  },
  usageStack: {
    gap: spacing.sm,
    marginTop: 4
  }
}))
