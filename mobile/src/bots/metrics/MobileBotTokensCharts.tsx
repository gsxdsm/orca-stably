import { Pressable, Text, View } from 'react-native'
import { Bot, CalendarDays, ChevronRight, Cpu, Layers } from 'lucide-react-native'
import type {
  BotUsageModelBreakdown,
  BotUsageTokenTotals
} from '../../../../src/shared/bots/bot-usage-metrics'
import { MobileAgentIcon } from '../../components/icons/MobileAgentIcon'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import { MobileBotAvatar } from '../avatars/MobileBotAvatar'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import { formatMetricsPercent } from './bot-metrics-types'
import {
  cacheHitTone,
  formatCompactTokens,
  formatUsdCost,
  type MergedBotUsageRow,
  type MergedDailyTokenPoint
} from './bot-usage-metrics-merge'
import { mobileBotTokensStylesSheet } from './mobile-bot-tokens-styles'

function formatShortDay(ms: number, locale: string): string {
  try {
    return new Date(ms).toLocaleDateString(locale, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

export function useCacheHitColor(rate: number | null): string {
  const colors = useMobileColors()
  const tone = cacheHitTone(rate)
  if (tone === 'good') {
    return colors.agentDone
  }
  if (tone === 'warn') {
    return colors.agentWorking
  }
  if (tone === 'low') {
    return colors.statusRed
  }
  return colors.textMuted
}

/** Stacked proportional Token Mix bar: Cache read, Cache write, New input, Output. */
export function MetricsTokenMixBar(props: { summary: BotUsageTokenTotals }) {
  const styles = useThemedStyles(mobileBotTokensStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { summary } = props

  const segments = [
    {
      key: 'cache-read',
      label: t('bots.metrics.tokens.cacheRead', 'Cache read'),
      value: summary.cacheReadTokens,
      color: colors.agentDone
    },
    {
      key: 'cache-write',
      label: t('bots.metrics.tokens.cacheWrite', 'Cache write'),
      value: summary.cacheWriteTokens,
      color: colors.accentBlue
    },
    {
      key: 'new-input',
      label: t('bots.metrics.tokens.newInput', 'New input'),
      value: summary.newInputTokens,
      color: colors.agentWorking
    },
    {
      key: 'output',
      label: t('bots.metrics.tokens.output', 'Output'),
      value: summary.outputTokens,
      color: colors.statusPurple
    }
  ]

  const total = segments.reduce((sum, seg) => sum + seg.value, 0)

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <Layers size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>{t('bots.metrics.tokens.tokenMix', 'Token mix')}</Text>
        </View>
        <Text style={styles.cardMeta}>
          {t('bots.metrics.tokens.totalShort', '{{tokens}} total', {
            tokens: formatCompactTokens(total)
          })}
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
        {segments.map((seg) => (
          <View key={seg.key} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: seg.color }]} />
            <Text style={styles.legendLabel} numberOfLines={1}>
              {seg.label}
            </Text>
            <Text style={styles.legendValue}>{formatCompactTokens(seg.value)}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** Daily token volume bar chart color-coded by cache hit rate (green >=70%, amber 40-69%, red <40%). */
export function MetricsDailyTokensChart(props: {
  series: readonly MergedDailyTokenPoint[]
  bestDay: MergedDailyTokenPoint | null
  activeDays: number
  compact?: boolean
}) {
  const styles = useThemedStyles(mobileBotTokensStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const locale = intlLocaleFor(useMobileUiLocale())

  const maxTokens = Math.max(1, ...props.series.map((p) => p.totalTokens))
  const first = props.series[0]
  const last = props.series[props.series.length - 1]

  const barColor = (point: MergedDailyTokenPoint): string => {
    if (point.totalTokens <= 0) {
      return colors.translucentFill
    }
    const tone = cacheHitTone(point.cacheHitRate)
    if (tone === 'good') {
      return colors.agentDone
    }
    if (tone === 'warn') {
      return colors.agentWorking
    }
    if (tone === 'low') {
      return colors.statusRed
    }
    return colors.accentBlue
  }

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <CalendarDays size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>
            {t('bots.metrics.tokens.dailyTitle', 'Daily tokens & cache hit')}
          </Text>
        </View>
        <Text style={styles.cardMeta}>
          {t('bots.metrics.activeDaysCount', '{{count}} active d', { count: props.activeDays })}
        </Text>
      </View>

      <View style={[styles.barChartRow, props.compact && styles.barChartRowCompact]}>
        {props.series.map((point) => {
          const pct =
            point.totalTokens > 0
              ? Math.max(12, Math.round((point.totalTokens / maxTokens) * 100))
              : 5
          return (
            <View key={point.day} style={styles.barColumn}>
              <View style={styles.barTrack}>
                <View
                  style={[styles.barFill, { height: `${pct}%`, backgroundColor: barColor(point) }]}
                />
              </View>
            </View>
          )
        })}
      </View>

      <View style={styles.axisRow}>
        <Text style={styles.axisText}>{first ? formatShortDay(first.dayStartMs, locale) : ''}</Text>
        {props.bestDay ? (
          <Text style={styles.bestDayText} numberOfLines={1}>
            {t('bots.metrics.tokens.peakDay', 'Peak {{day}}: {{tokens}} · {{hit}} hit', {
              day: formatShortDay(props.bestDay.dayStartMs, locale),
              tokens: formatCompactTokens(props.bestDay.totalTokens),
              hit: formatMetricsPercent(props.bestDay.cacheHitRate)
            })}
          </Text>
        ) : (
          <Text style={styles.axisText}>{t('bots.metrics.noActivity', 'No activity')}</Text>
        )}
        <Text style={styles.axisText}>{last ? t('bots.metrics.today', 'Today') : ''}</Text>
      </View>
    </View>
  )
}

/** Per-bot token & cache hit leaderboard. */
export function MetricsBotTokenLeaderboardCard(props: {
  rows: readonly MergedBotUsageRow[]
  showHost: boolean
  onSelectBot: (target: MobileBotTarget) => void
}) {
  const styles = useThemedStyles(mobileBotTokensStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <Bot size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>
            {t('bots.metrics.tokens.botsTitle', 'Tokens by bot')}
          </Text>
        </View>
        <Text style={styles.cardMeta}>
          {t('bots.metrics.tokens.botsCount', '{{count}} bots', { count: props.rows.length })}
        </Text>
      </View>

      {props.rows.length === 0 ? (
        <Text style={styles.emptyInlineText}>
          {t('bots.metrics.noBots', 'No bots found on connected computers.')}
        </Text>
      ) : (
        <View>
          {props.rows.map((row, index) => (
            <BotTokenRow
              key={row.target.key}
              row={row}
              separated={index > 0}
              showHost={props.showHost}
              onPress={() => props.onSelectBot(row.target)}
            />
          ))}
        </View>
      )}
    </View>
  )
}

function BotTokenRow(props: {
  row: MergedBotUsageRow
  separated: boolean
  showHost: boolean
  onPress: () => void
}) {
  const styles = useThemedStyles(mobileBotTokensStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { target, entry, shareOfTokens } = props.row
  const { summary } = entry
  const hitColor = useCacheHitColor(summary.cacheHitRate)

  return (
    <Pressable
      testID={`bot-token-row-${target.bot.id}`}
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.row,
        props.separated && styles.rowSeparated,
        pressed && styles.rowPressed
      ]}
    >
      <View style={styles.rowTop}>
        <MobileBotAvatar avatar={mobileBotAvatarSource(target.bot, target.hostKey)} size={28} />
        <View style={styles.rowInfo}>
          <View style={styles.nameLine}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {target.bot.name}
            </Text>
            {props.showHost ? (
              <View style={styles.hostBadge}>
                <Text style={styles.hostBadgeText} numberOfLines={1}>
                  {target.hostName}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.rowSub} numberOfLines={1}>
            {t('bots.metrics.tokens.botSub', '{{cost}} · {{sessions}} sessions', {
              cost: formatUsdCost(summary.estimatedCostUsd),
              sessions: summary.sessions
            })}
          </Text>
        </View>
        <View style={styles.rightCluster}>
          {summary.cacheHitRate !== null ? (
            <View style={styles.hitPill}>
              <Text style={[styles.hitPillText, { color: hitColor }]}>
                {formatMetricsPercent(summary.cacheHitRate)}
              </Text>
            </View>
          ) : null}
          <Text style={styles.rightValue}>{formatCompactTokens(summary.totalTokens)}</Text>
          <ChevronRight size={15} color={colors.textMuted} />
        </View>
      </View>

      <View style={styles.shareTrack}>
        <View
          style={[
            styles.shareFill,
            {
              width: `${summary.totalTokens > 0 ? Math.max(4, Math.round(shareOfTokens * 100)) : 0}%`,
              backgroundColor: hitColor
            }
          ]}
        />
      </View>
    </Pressable>
  )
}

/** Fleet or per-bot model breakdown card. */
export function MetricsModelBreakdownCard(props: {
  rows: readonly (BotUsageModelBreakdown & { share?: number })[]
  totalTokens: number
}) {
  const styles = useThemedStyles(mobileBotTokensStylesSheet)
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
          <Text style={styles.cardTitle}>{t('bots.metrics.tokens.byModel', 'By model')}</Text>
        </View>
        <Text style={styles.cardMeta}>{props.rows.length}</Text>
      </View>

      {props.rows.map((row, index) => (
        <ModelRow
          key={`${row.provider}-${row.model}`}
          row={row}
          totalTokens={props.totalTokens}
          separated={index > 0}
        />
      ))}
    </View>
  )
}

function ModelRow(props: {
  row: BotUsageModelBreakdown & { share?: number }
  totalTokens: number
  separated: boolean
}) {
  const styles = useThemedStyles(mobileBotTokensStylesSheet)
  const t = useMobileTranslation()
  const { row, totalTokens } = props
  const hitColor = useCacheHitColor(row.cacheHitRate)
  const share = row.share ?? (totalTokens > 0 ? row.totalTokens / totalTokens : 0)

  return (
    <View style={[styles.row, props.separated && styles.rowSeparated]}>
      <View style={styles.rowTop}>
        <MobileAgentIcon agentId={row.provider} size={16} />
        <View style={styles.rowInfo}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {row.model}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {t('bots.metrics.tokens.modelSub', '{{cost}} · {{sessions}} sessions', {
              cost: formatUsdCost(row.estimatedCostUsd),
              sessions: row.sessions
            })}
          </Text>
        </View>
        <View style={styles.rightCluster}>
          {row.cacheHitRate !== null ? (
            <View style={styles.hitPill}>
              <Text style={[styles.hitPillText, { color: hitColor }]}>
                {formatMetricsPercent(row.cacheHitRate)}
              </Text>
            </View>
          ) : null}
          <Text style={styles.rightValue}>{formatCompactTokens(row.totalTokens)}</Text>
        </View>
      </View>
      <View style={styles.shareTrack}>
        <View
          style={[
            styles.shareFill,
            { width: `${Math.max(4, Math.round(share * 100))}%`, backgroundColor: hitColor }
          ]}
        />
      </View>
    </View>
  )
}
