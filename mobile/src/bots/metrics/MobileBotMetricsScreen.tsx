import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Cpu,
  RefreshCw,
  Server
} from 'lucide-react-native'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { PickerModal } from '../../components/sheets/PickerModal'
import { useNow } from '../../hooks/use-now'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { spacing } from '../../theme/mobile-theme'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import {
  BOT_METRICS_RANGES,
  formatMetricsDuration,
  formatMetricsPercent,
  type BotMetricsRange
} from './bot-metrics-model'
import {
  MetricsAgentBreakdownCard,
  MetricsDailyActivityChart,
  MetricsStatCard,
  MetricsStatusMixBar
} from './MobileBotMetricsCharts'
import { MobileBotMetricsDetailSheet } from './MobileBotMetricsDetailSheet'
import {
  MetricsBotsLeaderboardCard,
  MetricsMachinesCard,
  MetricsOrcaTotalsCard
} from './MobileBotMetricsSections'
import { mobileBotMetricsScreenStylesSheet } from './mobile-bot-metrics-screen-styles'
import { useMobileBotMetrics } from './use-mobile-bot-metrics'

function singleParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.length > 0) {
    return value
  }
  if (Array.isArray(value) && typeof value[0] === 'string' && value[0].length > 0) {
    return value[0]
  }
  return null
}

/**
 * Multi-machine Mobile Bot Metrics screen.
 * Aggregates bot tasks, worker runs, success rates, daily activity, per-bot breakdown,
 * per-agent breakdown, and Orca totals across directly paired hosts and relayed servers.
 */
export function MobileBotMetricsScreen(): React.JSX.Element {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const locale = intlLocaleFor(useMobileUiLocale())
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { isWideLayout, contentMaxWidth, width } = useResponsiveLayout()
  const isCompact = width < 380
  const now = useNow(60_000, true)

  const params = useLocalSearchParams<{ botId?: string | string[]; hostKey?: string | string[] }>()
  const initialBotId = singleParam(params.botId)
  const initialHostKey = singleParam(params.hostKey)

  const [range, setRange] = useState<BotMetricsRange>('30d')
  const [hostFilterKey, setHostFilterKey] = useState<string | null>(null)
  const [machinePickerOpen, setMachinePickerOpen] = useState(false)
  const [selectedBot, setSelectedBot] = useState<MobileBotTarget | null>(null)
  const openedInitialBotRef = useRef(false)

  const {
    snapshot,
    entries,
    targets,
    machines,
    connectedHostCount,
    orcaStats,
    loading,
    anyFailed,
    readers,
    refresh
  } = useMobileBotMetrics({ range, hostKey: hostFilterKey, now, active: true })

  useEffect(() => {
    if (openedInitialBotRef.current || !initialBotId || targets.length === 0) {
      return
    }
    const match = targets.find(
      (target) =>
        target.bot.id === initialBotId && (!initialHostKey || target.hostKey === initialHostKey)
    )
    if (match) {
      openedInitialBotRef.current = true
      setSelectedBot(match)
    }
  }, [initialBotId, initialHostKey, targets])

  const selectedMachine = useMemo(
    () => (hostFilterKey ? (machines.find((m) => m.hostKey === hostFilterKey) ?? null) : null),
    [machines, hostFilterKey]
  )

  const machinePickerOptions = useMemo(
    () => [
      { value: '__all__', label: t('bots.metrics.allMachines', 'All machines') },
      ...machines.map((machine) => ({
        value: machine.hostKey,
        label: machine.online
          ? machine.hostName
          : `${machine.hostName} (${t('bots.metrics.offline', 'Offline')})`
      }))
    ],
    [machines, t]
  )

  const rangeLabel = (value: BotMetricsRange): string => {
    switch (value) {
      case '24h':
        return t('bots.metrics.range.24h', '24h')
      case '7d':
        return t('bots.metrics.range.7d', '7d')
      case '30d':
        return t('bots.metrics.range.30d', '30d')
      case 'all':
        return t('bots.metrics.range.all', 'All')
    }
  }

  const { summary } = snapshot

  const kpiCards = [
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
    <View testID="mobile-bot-metrics-screen" style={[styles.screen, { paddingTop: insets.top }]}>
      {readers}
      <View style={styles.header}>
        <View style={styles.headerLeading}>
          <NavBarButton
            icon={ChevronLeft}
            accessibilityLabel={t('common.back', 'Back')}
            onPress={() => router.back()}
          />
          <Text style={styles.headerTitle} numberOfLines={1}>
            {t('bots.metrics.title', 'Bot Metrics')}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <NavBarButton
            icon={RefreshCw}
            accessibilityLabel={t('bots.metrics.refresh', 'Refresh bot metrics')}
            onPress={refresh}
          />
        </View>
      </View>

      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterBarContent}
        >
          {BOT_METRICS_RANGES.map((option) => {
            const active = range === option
            return (
              <Pressable
                key={option}
                testID={`bot-metrics-range-${option}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setRange(option)}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]} numberOfLines={1}>
                  {rangeLabel(option)}
                </Text>
              </Pressable>
            )
          })}

          {machines.length > 1 ? (
            <Pressable
              testID="bot-metrics-machine-filter"
              accessibilityRole="button"
              onPress={() => setMachinePickerOpen(true)}
              style={[styles.pill, hostFilterKey !== null && styles.pillActive]}
            >
              <Server
                size={12}
                color={hostFilterKey !== null ? colors.onAccent : colors.textSecondary}
              />
              <Text
                style={[styles.pillText, hostFilterKey !== null && styles.pillTextActive]}
                numberOfLines={1}
              >
                {selectedMachine
                  ? selectedMachine.hostName
                  : t('bots.metrics.allMachines', 'All machines')}
              </Text>
              <ChevronDown
                size={12}
                color={hostFilterKey !== null ? colors.onAccent : colors.textSecondary}
              />
            </Pressable>
          ) : null}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isCompact && styles.scrollContentCompact,
          { paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.lg) },
          isWideLayout && { maxWidth: contentMaxWidth, width: '100%', alignSelf: 'center' }
        ]}
      >
        {loading && targets.length === 0 ? (
          <MobileStateView loading title={t('bots.metrics.loading', 'Loading bot metrics…')} />
        ) : connectedHostCount === 0 && targets.length === 0 ? (
          <MobileStateView
            icon={BarChart3}
            title={t('bots.metrics.noComputersTitle', 'No connected computers')}
            message={t(
              'bots.metrics.noComputersMessage',
              'Connect a paired computer to see live bot metrics.'
            )}
          />
        ) : !snapshot.hasAnyData && snapshot.hasAnyEntriesOutsideRange ? (
          <MobileStateView
            icon={BarChart3}
            title={t('bots.metrics.emptyRangeTitle', 'No activity in this window')}
            message={t(
              'bots.metrics.emptyRangeMessage',
              'Try a wider time range to see older bot tasks and worker runs.'
            )}
            action={{
              label: t('bots.metrics.showAllTime', 'Show All time'),
              onPress: () => setRange('all')
            }}
          />
        ) : (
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

            {isWideLayout ? (
              <View style={styles.kpiRow}>
                {kpiCards.map(({ key, ...card }) => (
                  <MetricsStatCard key={key} {...card} />
                ))}
              </View>
            ) : (
              <View style={styles.kpiGrid}>
                <View style={styles.kpiRow}>
                  {kpiCards.slice(0, 2).map(({ key, ...card }) => (
                    <MetricsStatCard key={key} compact={isCompact} {...card} />
                  ))}
                </View>
                <View style={styles.kpiRow}>
                  {kpiCards.slice(2, 4).map(({ key, ...card }) => (
                    <MetricsStatCard key={key} compact={isCompact} {...card} />
                  ))}
                </View>
              </View>
            )}

            <MetricsDailyActivityChart
              compact={isCompact}
              series={snapshot.dailySeries}
              bestDay={snapshot.bestDay}
              activeDays={summary.activeDays}
            />

            <MetricsStatusMixBar summary={summary} />

            <MetricsBotsLeaderboardCard
              rows={snapshot.byBot}
              activeBots={summary.activeBots}
              totalBots={summary.totalBots}
              showHost={machines.length > 1}
              onSelectBot={setSelectedBot}
            />

            <MetricsAgentBreakdownCard rows={snapshot.byAgent} />

            <MetricsMachinesCard rows={snapshot.byHost} />

            {orcaStats ? <MetricsOrcaTotalsCard stats={orcaStats} /> : null}
          </>
        )}
      </ScrollView>

      <PickerModal
        visible={machinePickerOpen}
        title={t('bots.metrics.filterMachine', 'Machine')}
        options={machinePickerOptions}
        selected={hostFilterKey ?? '__all__'}
        onSelect={(value) => {
          setHostFilterKey(value === '__all__' ? null : value)
          setMachinePickerOpen(false)
        }}
        onClose={() => setMachinePickerOpen(false)}
      />

      <MobileBotMetricsDetailSheet
        target={selectedBot}
        machines={machines}
        entries={entries}
        range={range}
        now={now}
        onClose={() => setSelectedBot(null)}
        onOpenTasks={() => {
          setSelectedBot(null)
          router.push('/bot-tasks')
        }}
      />
    </View>
  )
}
