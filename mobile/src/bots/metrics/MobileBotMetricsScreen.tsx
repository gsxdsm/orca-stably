import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown, ChevronLeft, RefreshCw, Server } from 'lucide-react-native'
import {
  BOT_USAGE_METRICS_RANGES,
  type BotUsageMetricsRange
} from '../../../../src/shared/bots/bot-usage-metrics'
import { MobileSegmentedControl } from '../../components/controls/MobileSegmentedControl'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { PickerModal } from '../../components/sheets/PickerModal'
import { useNow } from '../../hooks/use-now'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useResponsiveLayout } from '../../layout/responsive-layout'
import { spacing } from '../../theme/mobile-theme'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotMetricsRange } from './bot-metrics-model'
import { mobileBotMetricsScreenStylesSheet } from './mobile-bot-metrics-screen-styles'
import { MobileBotTasksTabContent } from './MobileBotTasksTabContent'
import { MobileBotTokensDetailSheet } from './MobileBotTokensDetailSheet'
import { MobileBotTokensTabContent } from './MobileBotTokensTabContent'
import { useMobileBotMetrics } from './use-mobile-bot-metrics'
import { useMobileBotUsageMetrics } from './use-mobile-bot-usage-metrics'

type MetricsViewTab = 'tokens' | 'tasks'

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
 * Defaults to Tokens & Cache (cache hit rate, token mix, per-bot & per-source token breakdown)
 * with a second tab for Tasks & Workers across all paired and relayed machines.
 */
export function MobileBotMetricsScreen(): React.JSX.Element {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { isWideLayout, contentMaxWidth, width } = useResponsiveLayout()
  const isCompact = width < 380
  const now = useNow(60_000, true)

  const params = useLocalSearchParams<{ botId?: string | string[]; hostKey?: string | string[] }>()
  const initialBotId = singleParam(params.botId)
  const initialHostKey = singleParam(params.hostKey)

  const [viewTab, setViewTab] = useState<MetricsViewTab>('tokens')
  const [range, setRange] = useState<BotUsageMetricsRange>('30d')
  const [hostFilterKey, setHostFilterKey] = useState<string | null>(null)
  const [machinePickerOpen, setMachinePickerOpen] = useState(false)
  const [selectedBot, setSelectedBot] = useState<MobileBotTarget | null>(null)
  const openedInitialBotRef = useRef(false)

  const taskRange: BotMetricsRange = range === '90d' ? 'all' : range
  const {
    snapshot,
    entries,
    targets,
    machines,
    connectedHostCount,
    orcaStats,
    loading: tasksLoading,
    anyFailed,
    readers,
    refresh: refreshTasks
  } = useMobileBotMetrics({ range: taskRange, hostKey: hostFilterKey, now, active: true })

  const {
    merged: usageMerged,
    loading: usageLoading,
    unsupportedCount,
    failedCount,
    refresh: refreshUsage
  } = useMobileBotUsageMetrics({ targets, range, hostKey: hostFilterKey, now, active: true })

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

  const selectedBotUsage = useMemo(() => {
    if (!selectedBot) {
      return null
    }
    return usageMerged.byBot.find((row) => row.target.key === selectedBot.key)?.entry ?? null
  }, [selectedBot, usageMerged.byBot])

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

  const rangeLabel = (value: BotUsageMetricsRange): string => {
    switch (value) {
      case '24h':
        return t('bots.metrics.range.24h', '24h')
      case '7d':
        return t('bots.metrics.range.7d', '7d')
      case '30d':
        return t('bots.metrics.range.30d', '30d')
      case '90d':
        return t('bots.metrics.range.90d', '90d')
      case 'all':
        return t('bots.metrics.range.all', 'All')
    }
  }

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
            onPress={() => {
              refreshUsage()
              refreshTasks()
            }}
          />
        </View>
      </View>

      <View style={styles.tabBarWrap}>
        <MobileSegmentedControl
          segments={[
            { value: 'tokens' as const, label: t('bots.metrics.tab.tokens', 'Tokens & Cache') },
            { value: 'tasks' as const, label: t('bots.metrics.tab.tasks', 'Tasks & Workers') }
          ]}
          selected={viewTab}
          onSelect={setViewTab}
          tabs
          testIDPrefix="bot-metrics-tab-"
        />
      </View>

      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterBarContent}
        >
          {BOT_USAGE_METRICS_RANGES.map((option) => {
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
        {viewTab === 'tokens' ? (
          <MobileBotTokensTabContent
            merged={usageMerged}
            loading={usageLoading}
            unsupportedCount={unsupportedCount}
            failedCount={failedCount}
            connectedHostCount={connectedHostCount}
            showMachineBadges={machines.length > 1}
            isWideLayout={isWideLayout}
            isCompact={isCompact}
            onSelectBot={setSelectedBot}
            onShowAllTime={() => setRange('all')}
          />
        ) : (
          <MobileBotTasksTabContent
            snapshot={snapshot}
            orcaStats={orcaStats}
            loading={tasksLoading}
            anyFailed={anyFailed}
            targetCount={targets.length}
            connectedHostCount={connectedHostCount}
            showMachineBadges={machines.length > 1}
            isWideLayout={isWideLayout}
            isCompact={isCompact}
            onSelectBot={setSelectedBot}
            onShowAllTime={() => setRange('all')}
          />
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

      <MobileBotTokensDetailSheet
        target={selectedBot}
        usageEntry={selectedBotUsage}
        machines={machines}
        taskEntries={entries}
        range={range}
        now={now}
        initialTab={viewTab}
        onClose={() => setSelectedBot(null)}
        onOpenTasks={() => {
          setSelectedBot(null)
          router.push('/bot-tasks')
        }}
      />
    </View>
  )
}
