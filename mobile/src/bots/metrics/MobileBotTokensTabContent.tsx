import { Text, View } from 'react-native'
import { Activity, AlertCircle, Coins, DatabaseZap, Sparkles } from 'lucide-react-native'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import { formatMetricsPercent } from './bot-metrics-types'
import {
  formatCompactTokens,
  formatUsdCost,
  type MergedBotUsageMetrics
} from './bot-usage-metrics-merge'
import { MetricsStatCard } from './MobileBotMetricsCharts'
import { mobileBotMetricsScreenStylesSheet } from './mobile-bot-metrics-screen-styles'
import {
  MetricsBotTokenLeaderboardCard,
  MetricsDailyTokensChart,
  MetricsModelBreakdownCard,
  MetricsTokenMixBar,
  useCacheHitColor
} from './MobileBotTokensCharts'

export function MobileBotTokensTabContent(props: {
  merged: MergedBotUsageMetrics
  loading: boolean
  unsupportedCount: number
  failedCount: number
  connectedHostCount: number
  showMachineBadges: boolean
  isWideLayout: boolean
  isCompact: boolean
  onSelectBot: (target: MobileBotTarget) => void
  onShowAllTime: () => void
}) {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const locale = intlLocaleFor(useMobileUiLocale())
  const { merged, loading, unsupportedCount, failedCount, connectedHostCount } = props
  const { summary } = merged
  const hitColor = useCacheHitColor(summary.cacheHitRate)

  if (loading && !merged.hasAnyData) {
    return (
      <MobileStateView
        loading
        title={t('bots.metrics.tokens.loading', 'Loading token & cache metrics…')}
      />
    )
  }

  if (connectedHostCount === 0 && !merged.hasAnyData) {
    return (
      <MobileStateView
        icon={DatabaseZap}
        title={t('bots.metrics.noComputersTitle', 'No connected computers')}
        message={t(
          'bots.metrics.noComputersMessage',
          'Connect a paired computer to see live bot metrics.'
        )}
      />
    )
  }

  if (!merged.hasAnyData && unsupportedCount > 0) {
    return (
      <MobileStateView
        icon={DatabaseZap}
        title={t('bots.metrics.tokens.hostUpgradeTitle', 'Update Orca on host')}
        message={t(
          'bots.metrics.tokens.hostUpgradeMessage',
          'Update Orca on your Mac or paired server to enable per-bot token & cache analytics.'
        )}
      />
    )
  }

  if (!merged.hasAnyData) {
    return (
      <MobileStateView
        icon={Sparkles}
        title={t('bots.metrics.tokens.emptyTitle', 'No bot token usage in this window')}
        message={t(
          'bots.metrics.tokens.emptyMessage',
          'Enable usage tracking on your host or pick a wider time range to inspect bot tokens and cache hit rate.'
        )}
        action={
          merged.range !== 'all'
            ? {
                label: t('bots.metrics.showAllTime', 'Show All time'),
                onPress: props.onShowAllTime
              }
            : undefined
        }
      />
    )
  }

  const kpiCards = [
    {
      key: 'tokens',
      label: t('bots.metrics.tokens.totalTokens', 'Total tokens'),
      value: formatCompactTokens(summary.totalTokens),
      sublabel: t('bots.metrics.tokens.inOutSub', '{{in}} in · {{out}} out', {
        in: formatCompactTokens(summary.newInputTokens),
        out: formatCompactTokens(summary.outputTokens)
      }),
      icon: <Sparkles size={14} color={colors.accentBlue} />
    },
    {
      key: 'cache-hit',
      label: t('bots.metrics.tokens.cacheHit', 'Cache hit'),
      value: formatMetricsPercent(summary.cacheHitRate),
      sublabel: t('bots.metrics.tokens.cacheReadSub', '{{read}} read', {
        read: formatCompactTokens(summary.cacheReadTokens)
      }),
      icon: <DatabaseZap size={14} color={hitColor} />,
      accentColor: summary.cacheHitRate !== null ? hitColor : undefined
    },
    {
      key: 'cost',
      label: t('bots.metrics.tokens.estCost', 'Est. cost'),
      value: formatUsdCost(summary.estimatedCostUsd),
      sublabel: t('bots.metrics.tokens.cacheWriteSub', '{{write}} cache write', {
        write: formatCompactTokens(summary.cacheWriteTokens)
      }),
      icon: <Coins size={14} color={colors.agentWorking} />
    },
    {
      key: 'sessions',
      label: t('bots.metrics.tokens.sessions', 'Sessions'),
      value: summary.sessions.toLocaleString(locale),
      sublabel: t('bots.metrics.tokens.turnsSub', '{{turns}} turns', {
        turns: summary.turns.toLocaleString(locale)
      }),
      icon: <Activity size={14} color={colors.statusPurple} />
    }
  ]

  return (
    <>
      {unsupportedCount > 0 || failedCount > 0 ? (
        <View style={styles.warningBanner}>
          <AlertCircle size={14} color={colors.statusAmberText} />
          <Text style={styles.warningText} numberOfLines={2}>
            {t(
              'bots.metrics.tokens.partialHosts',
              'Some machines did not return token usage. Showing available hosts.'
            )}
          </Text>
        </View>
      ) : null}

      {props.isWideLayout ? (
        <View style={styles.kpiRow}>
          {kpiCards.map(({ key, ...card }) => (
            <MetricsStatCard key={key} {...card} />
          ))}
        </View>
      ) : (
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            {kpiCards.slice(0, 2).map(({ key, ...card }) => (
              <MetricsStatCard key={key} compact={props.isCompact} {...card} />
            ))}
          </View>
          <View style={styles.kpiRow}>
            {kpiCards.slice(2, 4).map(({ key, ...card }) => (
              <MetricsStatCard key={key} compact={props.isCompact} {...card} />
            ))}
          </View>
        </View>
      )}

      <MetricsTokenMixBar summary={summary} />

      <MetricsDailyTokensChart
        compact={props.isCompact}
        series={merged.daily}
        bestDay={merged.bestDay}
        activeDays={summary.activeDays}
      />

      <MetricsBotTokenLeaderboardCard
        rows={merged.byBot}
        showHost={props.showMachineBadges}
        onSelectBot={props.onSelectBot}
      />

      <MetricsModelBreakdownCard rows={merged.byModel} totalTokens={summary.totalTokens} />
    </>
  )
}
