import { Text, View } from 'react-native'
import { Cpu, Home, MessageSquare, Zap } from 'lucide-react-native'
import type {
  BotUsageSessionItem,
  BotUsageSourceBreakdown,
  BotUsageSourceKind
} from '../../../../src/shared/bots/bot-usage-metrics'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { formatMetricsPercent } from './bot-metrics-types'
import { formatCompactTokens, formatUsdCost } from './bot-usage-formatters'
import { useCacheHitColor } from './MobileBotTokensCharts'

export function sourceLabel(
  source: BotUsageSourceKind,
  t: ReturnType<typeof useMobileTranslation>
): string {
  switch (source) {
    case 'home':
      return t('bots.metrics.source.home', 'Home chat')
    case 'chat':
      return t('bots.metrics.source.chat', 'Side chats')
    case 'automation':
      return t('bots.metrics.source.automation', 'Automations')
    case 'worker':
      return t('bots.metrics.source.worker', 'Spawned workers')
  }
}

function SourceIcon({ source, color }: { source: BotUsageSourceKind; color: string }) {
  switch (source) {
    case 'home':
      return <Home size={14} color={color} />
    case 'chat':
      return <MessageSquare size={14} color={color} />
    case 'automation':
      return <Zap size={14} color={color} />
    case 'worker':
      return <Cpu size={14} color={color} />
  }
}

export function BotTokenSourceRow(props: {
  row: BotUsageSourceBreakdown
  totalTokens: number
  separated: boolean
}) {
  const styles = useThemedStyles(detailSheetStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { row, totalTokens } = props
  const hitColor = useCacheHitColor(row.cacheHitRate)
  const pct = totalTokens > 0 ? Math.round((row.totalTokens / totalTokens) * 100) : 0

  return (
    <View style={[styles.subRow, props.separated && styles.subRowSeparated]}>
      <View style={styles.subRowTop}>
        <View style={styles.sourceLeft}>
          <SourceIcon source={row.source} color={colors.textSecondary} />
          <Text style={styles.subRowTitle} numberOfLines={1}>
            {sourceLabel(row.source, t)}
          </Text>
          <Text style={styles.pctMuted}>{pct}%</Text>
        </View>
        <View style={styles.rightCluster}>
          {row.cacheHitRate !== null ? (
            <View style={styles.hitPill}>
              <Text style={[styles.hitPillText, { color: hitColor }]}>
                {formatMetricsPercent(row.cacheHitRate)}
              </Text>
            </View>
          ) : null}
          <Text style={styles.subRowVal}>{formatCompactTokens(row.totalTokens)}</Text>
        </View>
      </View>
      <View style={styles.shareTrack}>
        <View
          style={[styles.shareFill, { width: `${Math.max(4, pct)}%`, backgroundColor: hitColor }]}
        />
      </View>
    </View>
  )
}

export function BotTokenSessionConsumerRow(props: {
  session: BotUsageSessionItem
  separated: boolean
}) {
  const styles = useThemedStyles(detailSheetStylesSheet)
  const t = useMobileTranslation()
  const { session } = props
  const hitColor = useCacheHitColor(session.cacheHitRate)

  return (
    <View style={[styles.subRow, props.separated && styles.subRowSeparated]}>
      <View style={styles.subRowTop}>
        <View style={styles.sessionInfo}>
          <Text style={styles.subRowTitle} numberOfLines={1}>
            {session.title}
          </Text>
          <Text style={styles.sessionMeta} numberOfLines={1}>
            {[
              sourceLabel(session.source, t),
              session.model ?? session.provider,
              formatUsdCost(session.estimatedCostUsd)
            ].join(' · ')}
          </Text>
        </View>
        <View style={styles.rightCluster}>
          {session.cacheHitRate !== null ? (
            <View style={styles.hitPill}>
              <Text style={[styles.hitPillText, { color: hitColor }]}>
                {formatMetricsPercent(session.cacheHitRate)}
              </Text>
            </View>
          ) : null}
          <Text style={styles.subRowVal}>{formatCompactTokens(session.totalTokens)}</Text>
        </View>
      </View>
    </View>
  )
}

export const detailSheetStylesSheet = themedStyleSheet((colors) => ({
  sheetRoot: { flexShrink: 1 },
  tabWrap: { paddingHorizontal: spacing.md, paddingBottom: spacing.xs },
  scroll: { flexShrink: 1 },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, gap: 10 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  heroMeta: { flex: 1, minWidth: 0, gap: 1 },
  heroName: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: colors.textPrimary },
  heroSub: { fontSize: 12, lineHeight: 16, color: colors.textSecondary },
  gridRow: { flexDirection: 'row', gap: 8 },
  sectionCard: {
    backgroundColor: colors.bgPanel,
    borderRadius: 12,
    borderWidth: 0.5,
    borderColor: colors.borderSubtle,
    padding: 13,
    gap: 8
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  cardTitleLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  cardTitle: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: colors.textPrimary },
  cardMeta: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  },
  subRow: { paddingVertical: 6, gap: 6 },
  subRowSeparated: { borderTopWidth: 0.5, borderTopColor: colors.separator },
  subRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  sourceLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  sessionInfo: { flex: 1, minWidth: 0, gap: 2 },
  subRowTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1
  },
  sessionMeta: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums']
  },
  pctMuted: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  },
  rightCluster: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  hitPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.bgRaised
  },
  hitPillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums']
  },
  subRowVal: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  shareTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: colors.bgRaised,
    overflow: 'hidden'
  },
  shareFill: { height: '100%', borderRadius: 999 },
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
  actionButtonPressed: { opacity: 0.85 },
  actionButtonText: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: colors.onAccent }
}))
