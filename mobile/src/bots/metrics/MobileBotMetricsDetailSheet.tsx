import { useMemo } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Activity, CheckCircle2, Clock, GitPullRequest, Inbox } from 'lucide-react-native'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import { MobileBotAvatar } from '../avatars/MobileBotAvatar'
import type { MobileBotMachine, MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import {
  computeBotMetrics,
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

export function MobileBotMetricsDetailSheet(props: {
  target: MobileBotTarget | null
  machines: readonly MobileBotMachine[]
  entries: readonly BotTaskRowEntry[]
  range: BotMetricsRange
  now: number
  onClose: () => void
  onOpenTasks: () => void
}) {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const insets = useSafeAreaInsets()
  const { target, machines, entries, range, now } = props

  const botSnapshot = useMemo(() => {
    if (!target) {
      return null
    }
    return computeBotMetrics({
      targets: [target],
      machines,
      entries,
      range,
      botKey: target.key,
      now
    })
  }, [target, machines, entries, range, now])

  return (
    <BottomDrawer visible={target !== null} onClose={props.onClose} contentScrollable>
      {target && botSnapshot ? (
        <View style={styles.sheetRoot}>
          <SheetHeader
            title={target.bot.name}
            trailing={{ label: t('common.done', 'Done'), onPress: props.onClose }}
          />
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
                size={42}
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

            <View style={styles.gridRow}>
              <MetricsStatCard
                compact
                label={t('bots.metrics.kpi.open', 'Open')}
                value={String(botSnapshot.summary.openItems)}
                sublabel={t('bots.metrics.kpi.workingSub', '{{count}} working', {
                  count: botSnapshot.summary.workingItems
                })}
                icon={<Activity size={14} color={colors.agentWorking} />}
                accentColor={botSnapshot.summary.workingItems > 0 ? colors.agentWorking : undefined}
              />
              <MetricsStatCard
                compact
                label={t('bots.metrics.kpi.completed', 'Completed')}
                value={String(botSnapshot.summary.doneItems)}
                sublabel={t('bots.metrics.kpi.rateSub', '{{rate}} rate', {
                  rate: formatMetricsPercent(botSnapshot.summary.completionRate)
                })}
                icon={<CheckCircle2 size={14} color={colors.agentDone} />}
                accentColor={botSnapshot.summary.doneItems > 0 ? colors.agentDone : undefined}
              />
            </View>

            <View style={styles.gridRow}>
              <MetricsStatCard
                compact
                label={t('bots.metrics.kpi.workers', 'Workers')}
                value={String(botSnapshot.summary.workers.total)}
                sublabel={t('bots.metrics.kpi.successSub', '{{rate}} ok · {{avg}}', {
                  rate: formatMetricsPercent(botSnapshot.summary.workers.successRate),
                  avg: formatMetricsDuration(botSnapshot.summary.workers.avgDurationMs)
                })}
                icon={<Clock size={14} color={colors.accentBlue} />}
              />
              <MetricsStatCard
                compact
                label={t('bots.metrics.kpi.prs', 'PRs')}
                value={String(botSnapshot.summary.prs.total)}
                sublabel={t('bots.metrics.kpi.prsSub', '{{merged}} merged · {{open}} open', {
                  merged: botSnapshot.summary.prs.merged,
                  open: botSnapshot.summary.prs.open
                })}
                icon={<GitPullRequest size={14} color={colors.statusPurple} />}
              />
            </View>

            <MetricsDailyActivityChart
              compact
              series={botSnapshot.dailySeries}
              bestDay={botSnapshot.bestDay}
              activeDays={botSnapshot.summary.activeDays}
            />

            <MetricsStatusMixBar summary={botSnapshot.summary} />

            <MetricsAgentBreakdownCard rows={botSnapshot.byAgent} />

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

const stylesSheet = themedStyleSheet((colors) => ({
  sheetRoot: {
    flexShrink: 1
  },
  scroll: {
    flexShrink: 1
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: 10
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4
  },
  heroMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  heroName: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.textPrimary
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 17,
    color: colors.textSecondary
  },
  gridRow: {
    flexDirection: 'row',
    gap: 8
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.accentBlue,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 4
  },
  actionButtonPressed: {
    opacity: 0.85
  },
  actionButtonText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.onAccent
  }
}))
