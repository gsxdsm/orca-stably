import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { CalendarDays, Cpu, Layers } from 'lucide-react-native'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import {
  formatMetricsDuration,
  formatMetricsPercent,
  type BotMetricsAgentRow,
  type BotMetricsDailyPoint,
  type BotMetricsSummary
} from './bot-metrics-model'
import { mobileBotMetricsChartStylesSheet } from './mobile-bot-metrics-chart-styles'

function formatShortDay(ms: number, locale: string): string {
  try {
    return new Date(ms).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

function formatAgentTitle(agent: string): string {
  switch (agent.toLowerCase()) {
    case 'claude':
      return 'Claude'
    case 'codex':
      return 'Codex'
    case 'antigravity':
      return 'Antigravity'
    case 'opencode':
      return 'OpenCode'
    case 'hermes':
      return 'Hermes'
    case 'muse':
      return 'Muse'
    case 'grok':
      return 'Grok'
    case 'pi':
      return 'Pi'
    default:
      return agent.length > 0 ? agent[0]!.toUpperCase() + agent.slice(1) : 'Agent'
  }
}

export function MetricsStatCard(props: {
  label: string
  value: string
  sublabel?: string
  icon: ReactNode
  accentColor?: string
  compact?: boolean
}) {
  const styles = useThemedStyles(mobileBotMetricsChartStylesSheet)
  return (
    <View style={[styles.statCard, props.compact && styles.statCardCompact]}>
      <View style={styles.statHeader}>
        <Text style={styles.statLabel} numberOfLines={1}>
          {props.label}
        </Text>
        <View style={styles.statIcon}>{props.icon}</View>
      </View>
      <Text
        style={[
          styles.statValue,
          props.compact && styles.statValueCompact,
          props.accentColor ? { color: props.accentColor } : null
        ]}
        numberOfLines={1}
      >
        {props.value}
      </Text>
      {props.sublabel ? (
        <Text style={styles.statSublabel} numberOfLines={1}>
          {props.sublabel}
        </Text>
      ) : null}
    </View>
  )
}

/** Daily activity bar chart + peak day callout, echoing desktop's DailyIntensityGrid & daily chart. */
export function MetricsDailyActivityChart(props: {
  series: readonly BotMetricsDailyPoint[]
  bestDay: BotMetricsDailyPoint | null
  activeDays: number
  compact?: boolean
}) {
  const styles = useThemedStyles(mobileBotMetricsChartStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const locale = intlLocaleFor(useMobileUiLocale())

  const maxScore = Math.max(1, ...props.series.map((point) => point.items + point.workers))
  const firstPoint = props.series[0]
  const lastPoint = props.series[props.series.length - 1]

  const barColorForIntensity = (intensity: BotMetricsDailyPoint['intensity']): string => {
    switch (intensity) {
      case 4:
        return colors.accentBlue
      case 3:
        return colors.agentDone
      case 2:
        return colors.agentWorking
      case 1:
        return colors.textMuted
      default:
        return colors.translucentFill
    }
  }

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <CalendarDays size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>{t('bots.metrics.dailyActivity', 'Daily activity')}</Text>
        </View>
        <Text style={styles.cardMeta} numberOfLines={1}>
          {t('bots.metrics.activeDaysCount', '{{count}} active d', { count: props.activeDays })}
        </Text>
      </View>

      <View style={[styles.barChartRow, props.compact && styles.barChartRowCompact]}>
        {props.series.map((point) => {
          const score = point.items + point.workers
          const heightPct = score > 0 ? Math.max(14, Math.round((score / maxScore) * 100)) : 6
          return (
            <View key={point.dateKey} style={styles.barColumn}>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${heightPct}%`,
                      backgroundColor: barColorForIntensity(point.intensity)
                    }
                  ]}
                />
              </View>
            </View>
          )
        })}
      </View>

      <View style={styles.axisRow}>
        <Text style={styles.axisText}>
          {firstPoint ? formatShortDay(firstPoint.dayStartMs, locale) : ''}
        </Text>
        {props.bestDay ? (
          <Text style={styles.bestDayText} numberOfLines={1}>
            {t('bots.metrics.peakDay', 'Peak {{day}}: {{items}} items', {
              day: formatShortDay(props.bestDay.dayStartMs, locale),
              items: props.bestDay.items
            })}
          </Text>
        ) : (
          <Text style={styles.axisText}>{t('bots.metrics.noActivity', 'No activity')}</Text>
        )}
        <Text style={styles.axisText}>{lastPoint ? t('bots.metrics.today', 'Today') : ''}</Text>
      </View>
    </View>
  )
}

/** Stacked proportional status mix bar, echoing desktop's TokenMixBar. */
export function MetricsStatusMixBar(props: { summary: BotMetricsSummary }) {
  const styles = useThemedStyles(mobileBotMetricsChartStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { summary } = props

  const segments = [
    {
      key: 'working',
      label: t('bots.metrics.status.working', 'Working'),
      value: summary.workingItems,
      color: colors.agentWorking
    },
    {
      key: 'needs_you',
      label: t('bots.metrics.status.needsYou', 'Needs you'),
      value: summary.needsYouItems,
      color: colors.agentQuestion
    },
    {
      key: 'waiting',
      label: t('bots.metrics.status.waiting', 'Waiting'),
      value: summary.waitingItems,
      color: colors.accentBlue
    },
    {
      key: 'planned',
      label: t('bots.metrics.status.planned', 'Planned'),
      value: summary.plannedItems,
      color: colors.textMuted
    },
    {
      key: 'done',
      label: t('bots.metrics.status.done', 'Done'),
      value: summary.doneItems,
      color: colors.agentDone
    },
    {
      key: 'canceled',
      label: t('bots.metrics.status.canceled', 'Canceled'),
      value: summary.canceledItems,
      color: colors.statusRed
    }
  ]

  const total = segments.reduce((sum, seg) => sum + seg.value, 0)
  const visibleLegend = segments.filter((seg) => seg.value > 0)

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <Layers size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>{t('bots.metrics.statusMix', 'Task status mix')}</Text>
        </View>
        <Text style={styles.cardMeta}>
          {t('bots.metrics.totalItemsCount', '{{count}} total', { count: total })}
        </Text>
      </View>

      <View style={styles.mixTrack}>
        {total > 0 ? (
          segments
            .filter((seg) => seg.value > 0)
            .map((seg) => (
              <View
                key={seg.key}
                style={[styles.mixSegment, { flex: seg.value, backgroundColor: seg.color }]}
              />
            ))
        ) : (
          <View style={[styles.mixSegment, { flex: 1, backgroundColor: colors.translucentFill }]} />
        )}
      </View>

      <View style={styles.legendGrid}>
        {(visibleLegend.length > 0 ? visibleLegend : segments.slice(0, 4)).map((seg) => (
          <View key={seg.key} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: seg.color }]} />
            <Text style={styles.legendLabel} numberOfLines={1}>
              {seg.label}
            </Text>
            <Text style={styles.legendValue}>{seg.value}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** Per-agent worker breakdown card, echoing desktop's UsageBreakdownSection. */
export function MetricsAgentBreakdownCard(props: { rows: readonly BotMetricsAgentRow[] }) {
  const styles = useThemedStyles(mobileBotMetricsChartStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()

  if (props.rows.length === 0) {
    return null
  }

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <Cpu size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>
            {t('bots.metrics.workersByAgent', 'Workers by agent')}
          </Text>
        </View>
        <Text style={styles.cardMeta}>
          {t('bots.metrics.agentsCount', '{{count}} agents', { count: props.rows.length })}
        </Text>
      </View>

      <View style={styles.breakdownList}>
        {props.rows.map((row, index) => (
          <View
            key={row.agent}
            style={[styles.breakdownRow, index > 0 && styles.breakdownRowSeparated]}
          >
            <View style={styles.breakdownHead}>
              <View style={styles.agentNameWrap}>
                <MobileAgentIcon agentId={row.agent} size={15} />
                <Text style={styles.agentName} numberOfLines={1}>
                  {formatAgentTitle(row.agent)}
                </Text>
              </View>
              <Text style={styles.breakdownRight} numberOfLines={1}>
                {t('bots.metrics.agentRunsMeta', '{{runs}} runs · {{rate}} ok', {
                  runs: row.workers,
                  rate: formatMetricsPercent(row.successRate)
                })}
              </Text>
            </View>
            <View style={styles.shareTrack}>
              <View
                style={[
                  styles.shareFill,
                  { width: `${Math.max(4, Math.round(row.share * 100))}%` }
                ]}
              />
            </View>
            <View style={styles.breakdownFoot}>
              <Text style={styles.breakdownSub}>
                {row.active > 0
                  ? t(
                      'bots.metrics.agentSubActive',
                      '{{active}} active · {{done}} done · {{failed}} failed',
                      { active: row.active, done: row.completed, failed: row.failed }
                    )
                  : t('bots.metrics.agentSubSettled', '{{done}} done · {{failed}} failed', {
                      done: row.completed,
                      failed: row.failed
                    })}
              </Text>
              {row.avgDurationMs !== null ? (
                <Text style={styles.breakdownSub}>
                  {t('bots.metrics.avgDuration', 'avg {{duration}}', {
                    duration: formatMetricsDuration(row.avgDurationMs)
                  })}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </View>
  )
}
