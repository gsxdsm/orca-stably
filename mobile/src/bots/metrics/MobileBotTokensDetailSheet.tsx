import { useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Activity,
  Bot,
  Clock,
  Coins,
  DatabaseZap,
  Flame,
  Inbox,
  Sparkles
} from 'lucide-react-native'
import type {
  BotUsageBotEntry,
  BotUsageMetricsRange
} from '../../../../src/shared/bots/bot-usage-metrics'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { MobileSegmentedControl } from '../../components/controls/MobileSegmentedControl'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import { MobileBotAvatar } from '../avatars/MobileBotAvatar'
import type { MobileBotMachine, MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import { computeBotMetrics, type BotMetricsRange } from './bot-metrics-model'
import { DAY_MS, formatMetricsPercent, localDateKey, startOfLocalDay } from './bot-metrics-types'
import { formatCompactTokens, formatUsdCost } from './bot-usage-formatters'
import type { MergedDailyTokenPoint } from './bot-usage-metrics-merge'
import {
  MetricsDailyActivityChart,
  MetricsStatCard,
  MetricsStatusMixBar
} from './MobileBotMetricsCharts'
import {
  MetricsDailyTokensChart,
  MetricsModelBreakdownCard,
  MetricsTokenMixBar,
  useCacheHitColor
} from './MobileBotTokensCharts'
import {
  BotTokenSessionConsumerRow,
  BotTokenSourceRow,
  detailSheetStylesSheet
} from './MobileBotTokensDetailRows'

type SheetTab = 'tokens' | 'tasks'

function buildBotDailySeries(
  entry: BotUsageBotEntry,
  range: BotUsageMetricsRange,
  now: number
): { series: MergedDailyTokenPoint[]; bestDay: MergedDailyTokenPoint | null; activeDays: number } {
  const byDay = new Map(entry.daily.map((p) => [p.day, p]))
  const dayCount = range === '24h' || range === '7d' ? 7 : 14
  const todayStart = startOfLocalDay(now)
  const series: MergedDailyTokenPoint[] = []
  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const dayStartMs = todayStart - offset * DAY_MS
    const day = localDateKey(dayStartMs)
    const pt = byDay.get(day)
    series.push({
      day,
      dayStartMs,
      totalTokens: pt?.totalTokens ?? 0,
      newInputTokens: pt?.newInputTokens ?? 0,
      outputTokens: pt?.outputTokens ?? 0,
      cacheReadTokens: pt?.cacheReadTokens ?? 0,
      cacheWriteTokens: pt?.cacheWriteTokens ?? 0,
      cacheHitRate: pt?.cacheHitRate ?? null,
      estimatedCostUsd: pt?.estimatedCostUsd ?? null
    })
  }
  let bestDay: MergedDailyTokenPoint | null = null
  for (const p of series) {
    if (p.totalTokens > 0 && (!bestDay || p.totalTokens > bestDay.totalTokens)) {
      bestDay = p
    }
  }
  return { series, bestDay, activeDays: entry.daily.filter((p) => p.totalTokens > 0).length }
}

export function MobileBotTokensDetailSheet(props: {
  target: MobileBotTarget | null
  usageEntry: BotUsageBotEntry | null
  machines: readonly MobileBotMachine[]
  taskEntries: readonly BotTaskRowEntry[]
  range: BotUsageMetricsRange
  now: number
  initialTab?: SheetTab
  onClose: () => void
  onOpenTasks: () => void
}) {
  const styles = useThemedStyles(detailSheetStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<SheetTab>(props.initialTab ?? 'tokens')
  const { target, usageEntry, machines, taskEntries, range, now } = props

  const taskRange: BotMetricsRange = range === '90d' ? 'all' : range
  const taskSnapshot = useMemo(() => {
    if (!target) {
      return null
    }
    return computeBotMetrics({
      targets: [target],
      machines,
      entries: taskEntries,
      range: taskRange,
      botKey: target.key,
      now
    })
  }, [target, machines, taskEntries, taskRange, now])

  const botDaily = useMemo(
    () => (usageEntry ? buildBotDailySeries(usageEntry, range, now) : null),
    [usageEntry, range, now]
  )

  const summary = usageEntry?.summary ?? null
  const hitColor = useCacheHitColor(summary?.cacheHitRate ?? null)

  return (
    <BottomDrawer visible={target !== null} onClose={props.onClose} contentScrollable>
      {target ? (
        <View style={styles.sheetRoot}>
          <SheetHeader
            title={target.bot.name}
            trailing={{ label: t('common.done', 'Done'), onPress: props.onClose }}
          />
          <View style={styles.tabWrap}>
            <MobileSegmentedControl
              segments={[
                { value: 'tokens' as const, label: t('bots.metrics.tab.tokens', 'Tokens & Cache') },
                { value: 'tasks' as const, label: t('bots.metrics.tab.tasks', 'Tasks & Workers') }
              ]}
              selected={tab}
              onSelect={setTab}
              onSheet
              tabs
            />
          </View>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(spacing.xl, insets.bottom + spacing.md) }
            ]}
          >
            <View style={styles.heroRow}>
              <MobileBotAvatar
                avatar={mobileBotAvatarSource(target.bot, target.hostKey)}
                size={40}
              />
              <View style={styles.heroMeta}>
                <Text style={styles.heroName} numberOfLines={1}>
                  {target.bot.name}
                </Text>
                <Text style={styles.heroSub} numberOfLines={1}>
                  {[
                    target.hostName,
                    target.bot.paused
                      ? t('bots.metrics.paused', 'Paused')
                      : target.online
                        ? t('bots.metrics.online', 'Online')
                        : t('bots.metrics.offline', 'Offline')
                  ].join(' · ')}
                </Text>
              </View>
            </View>

            {tab === 'tokens' && summary && usageEntry ? (
              <>
                <View style={styles.gridRow}>
                  <MetricsStatCard
                    compact
                    label={t('bots.metrics.tokens.totalTokens', 'Total tokens')}
                    value={formatCompactTokens(summary.totalTokens)}
                    sublabel={t('bots.metrics.tokens.inOutSub', '{{in}} in · {{out}} out', {
                      in: formatCompactTokens(summary.newInputTokens),
                      out: formatCompactTokens(summary.outputTokens)
                    })}
                    icon={<Sparkles size={14} color={colors.accentBlue} />}
                  />
                  <MetricsStatCard
                    compact
                    label={t('bots.metrics.tokens.cacheHit', 'Cache hit')}
                    value={formatMetricsPercent(summary.cacheHitRate)}
                    sublabel={t('bots.metrics.tokens.cacheReadSub', '{{read}} read', {
                      read: formatCompactTokens(summary.cacheReadTokens)
                    })}
                    icon={<DatabaseZap size={14} color={hitColor} />}
                    accentColor={summary.cacheHitRate !== null ? hitColor : undefined}
                  />
                </View>

                <View style={styles.gridRow}>
                  <MetricsStatCard
                    compact
                    label={t('bots.metrics.tokens.estCost', 'Est. cost')}
                    value={formatUsdCost(summary.estimatedCostUsd)}
                    sublabel={t('bots.metrics.tokens.cacheWriteSub', '{{write}} cache write', {
                      write: formatCompactTokens(summary.cacheWriteTokens)
                    })}
                    icon={<Coins size={14} color={colors.agentWorking} />}
                  />
                  <MetricsStatCard
                    compact
                    label={t('bots.metrics.tokens.sessions', 'Sessions')}
                    value={String(summary.sessions)}
                    sublabel={t('bots.metrics.tokens.turnsSub', '{{turns}} turns', {
                      turns: summary.turns
                    })}
                    icon={<Activity size={14} color={colors.statusPurple} />}
                  />
                </View>

                <MetricsTokenMixBar summary={summary} />

                {usageEntry.bySource.length > 0 ? (
                  <View style={styles.sectionCard}>
                    <View style={styles.cardTitleRow}>
                      <View style={styles.cardTitleLeft}>
                        <Bot size={15} color={colors.textSecondary} />
                        <Text style={styles.cardTitle}>
                          {t('bots.metrics.tokens.whereTokensGo', 'Where tokens go')}
                        </Text>
                      </View>
                    </View>
                    {usageEntry.bySource.map((src, index) => (
                      <BotTokenSourceRow
                        key={src.source}
                        row={src}
                        totalTokens={summary.totalTokens}
                        separated={index > 0}
                      />
                    ))}
                  </View>
                ) : null}

                {usageEntry.topSessions.length > 0 ? (
                  <View style={styles.sectionCard}>
                    <View style={styles.cardTitleRow}>
                      <View style={styles.cardTitleLeft}>
                        <Flame size={15} color={colors.agentQuestion} />
                        <Text style={styles.cardTitle}>
                          {t('bots.metrics.tokens.topConsumers', 'Top token consumers')}
                        </Text>
                      </View>
                      <Text style={styles.cardMeta}>{usageEntry.topSessions.length}</Text>
                    </View>
                    {usageEntry.topSessions.map((session, index) => (
                      <BotTokenSessionConsumerRow
                        key={session.sessionId}
                        session={session}
                        separated={index > 0}
                      />
                    ))}
                  </View>
                ) : null}

                <MetricsModelBreakdownCard
                  rows={usageEntry.byModel}
                  totalTokens={summary.totalTokens}
                />

                {botDaily ? (
                  <MetricsDailyTokensChart
                    compact
                    series={botDaily.series}
                    bestDay={botDaily.bestDay}
                    activeDays={botDaily.activeDays}
                  />
                ) : null}
              </>
            ) : taskSnapshot ? (
              <>
                <View style={styles.gridRow}>
                  <MetricsStatCard
                    compact
                    label={t('bots.metrics.kpi.open', 'Open')}
                    value={String(taskSnapshot.summary.openItems)}
                    sublabel={t('bots.metrics.kpi.workingSub', '{{count}} working', {
                      count: taskSnapshot.summary.workingItems
                    })}
                    icon={<Activity size={14} color={colors.agentWorking} />}
                  />
                  <MetricsStatCard
                    compact
                    label={t('bots.metrics.kpi.completed', 'Completed')}
                    value={String(taskSnapshot.summary.doneItems)}
                    sublabel={t('bots.metrics.kpi.rateSub', '{{rate}} rate', {
                      rate: formatMetricsPercent(taskSnapshot.summary.completionRate)
                    })}
                    icon={<Clock size={14} color={colors.agentDone} />}
                  />
                </View>
                <MetricsDailyActivityChart
                  compact
                  series={taskSnapshot.dailySeries}
                  bestDay={taskSnapshot.bestDay}
                  activeDays={taskSnapshot.summary.activeDays}
                />
                <MetricsStatusMixBar summary={taskSnapshot.summary} />
              </>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={props.onOpenTasks}
              style={({ pressed }) => [styles.actionButton, pressed && styles.actionButtonPressed]}
            >
              <Inbox size={16} color={colors.onAccent} />
              <Text style={styles.actionButtonText}>
                {t('bots.metrics.openBotTasks', 'Open Bot Tasks')}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      ) : null}
    </BottomDrawer>
  )
}
