import { Text, View } from 'react-native'
import { Activity, AlertCircle, BarChart3, CheckCircle2, Cpu } from 'lucide-react-native'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import type { HomeStatsSummary } from '../../stats/home-stats-total'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import {
  formatMetricsDuration,
  formatMetricsPercent,
  type BotMetricsSnapshot
} from './bot-metrics-model'
import {
  MetricsAgentBreakdownCard,
  MetricsDailyActivityChart,
  MetricsStatCard,
  MetricsStatusMixBar
} from './MobileBotMetricsCharts'
import {
  MetricsBotsLeaderboardCard,
  MetricsMachinesCard,
  MetricsOrcaTotalsCard
} from './MobileBotMetricsSections'
import { mobileBotMetricsScreenStylesSheet } from './mobile-bot-metrics-screen-styles'

export function MobileBotTasksTabContent(props: {
  snapshot: BotMetricsSnapshot
  orcaStats: HomeStatsSummary | null
  loading: boolean
  anyFailed: boolean
  targetCount: number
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
  const { snapshot, orcaStats, loading, anyFailed, targetCount, connectedHostCount } = props
  const { summary } = snapshot

  if (loading && targetCount === 0) {
    return <MobileStateView loading title={t('bots.metrics.loading', 'Loading bot metrics…')} />
  }
  if (connectedHostCount === 0 && targetCount === 0) {
    return (
      <MobileStateView
        icon={BarChart3}
        title={t('bots.metrics.noComputersTitle', 'No connected computers')}
        message={t(
          'bots.metrics.noComputersMessage',
          'Connect a paired computer to see live bot metrics.'
        )}
      />
    )
  }
  if (!snapshot.hasAnyData && snapshot.hasAnyEntriesOutsideRange) {
    return (
      <MobileStateView
        icon={BarChart3}
        title={t('bots.metrics.emptyRangeTitle', 'No activity in this window')}
        message={t(
          'bots.metrics.emptyRangeMessage',
          'Try a wider time range to see older bot tasks and worker runs.'
        )}
        action={{
          label: t('bots.metrics.showAllTime', 'Show All time'),
          onPress: props.onShowAllTime
        }}
      />
    )
  }

  const taskKpis = [
    {
      key: 'active',
      label: t('bots.metrics.kpi.active', 'Active'),
      value: summary.workingItems.toLocaleString(locale),
      sublabel: t('bots.metrics.kpi.liveWorkersSub', '{{count}} live workers', {
        count: summary.workers.active
      }),
      icon: <Activity size={14} color={colors.agentWorking} />,
      accentColor: summary.workingItems > 0 ? colors.agentWorking : undefined
    },
    {
      key: 'completed',
      label: t('bots.metrics.kpi.completed', 'Completed'),
      value: summary.doneItems.toLocaleString(locale),
      sublabel: t('bots.metrics.kpi.completionSub', '{{rate}} rate', {
        rate: formatMetricsPercent(summary.completionRate)
      }),
      icon: <CheckCircle2 size={14} color={colors.agentDone} />,
      accentColor: summary.doneItems > 0 ? colors.agentDone : undefined
    },
    {
      key: 'needs-you',
      label: t('bots.metrics.kpi.needsYou', 'Needs you'),
      value: summary.needsYouItems.toLocaleString(locale),
      sublabel: t('bots.metrics.kpi.waitingSub', '{{count}} waiting', {
        count: summary.waitingItems
      }),
      icon: <AlertCircle size={14} color={colors.agentQuestion} />,
      accentColor: summary.needsYouItems > 0 ? colors.agentQuestion : undefined
    },
    {
      key: 'workers',
      label: t('bots.metrics.kpi.workers', 'Workers'),
      value: summary.workers.total.toLocaleString(locale),
      sublabel:
        summary.prs.total > 0
          ? t('bots.metrics.kpi.workersPrSub', '{{rate}} ok · {{prs}} PRs', {
              rate: formatMetricsPercent(summary.workers.successRate),
              prs: summary.prs.total
            })
          : t('bots.metrics.kpi.workersAvgSub', '{{rate}} ok · {{avg}}', {
              rate: formatMetricsPercent(summary.workers.successRate),
              avg: formatMetricsDuration(summary.workers.avgDurationMs)
            }),
      icon: <Cpu size={14} color={colors.accentBlue} />
    }
  ]

  return (
    <>
      {anyFailed ? (
        <View style={styles.warningBanner}>
          <AlertCircle size={14} color={colors.statusAmberText} />
          <Text style={styles.warningText} numberOfLines={2}>
            {t(
              'bots.metrics.partialFailure',
              'Some bots could not be reached. Showing available metrics.'
            )}
          </Text>
        </View>
      ) : null}

      {props.isWideLayout ? (
        <View style={styles.kpiRow}>
          {taskKpis.map(({ key, ...card }) => (
            <MetricsStatCard key={key} {...card} />
          ))}
        </View>
      ) : (
        <View style={styles.kpiGrid}>
          <View style={styles.kpiRow}>
            {taskKpis.slice(0, 2).map(({ key, ...card }) => (
              <MetricsStatCard key={key} compact={props.isCompact} {...card} />
            ))}
          </View>
          <View style={styles.kpiRow}>
            {taskKpis.slice(2, 4).map(({ key, ...card }) => (
              <MetricsStatCard key={key} compact={props.isCompact} {...card} />
            ))}
          </View>
        </View>
      )}

      <MetricsDailyActivityChart
        compact={props.isCompact}
        series={snapshot.dailySeries}
        bestDay={snapshot.bestDay}
        activeDays={summary.activeDays}
      />

      <MetricsStatusMixBar summary={summary} />

      <MetricsBotsLeaderboardCard
        rows={snapshot.byBot}
        activeBots={summary.activeBots}
        totalBots={summary.totalBots}
        showHost={props.showMachineBadges}
        onSelectBot={props.onSelectBot}
      />

      <MetricsAgentBreakdownCard rows={snapshot.byAgent} />

      <MetricsMachinesCard rows={snapshot.byHost} />

      {orcaStats ? <MetricsOrcaTotalsCard stats={orcaStats} /> : null}
    </>
  )
}
