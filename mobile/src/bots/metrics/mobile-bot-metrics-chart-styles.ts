import { StyleSheet } from 'react-native'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

export const mobileBotMetricsChartStylesSheet = themedStyleSheet((colors) => ({
  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bgPanel,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 4
  },
  statCardCompact: {
    paddingHorizontal: 10,
    paddingVertical: 9
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6
  },
  statLabel: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors.textSecondary
  },
  statIcon: {
    opacity: 0.85
  },
  statValue: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  statValueCompact: {
    fontSize: 19,
    lineHeight: 24
  },
  statSublabel: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  },
  sectionCard: {
    backgroundColor: colors.bgPanel,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: 13,
    gap: 10
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  cardTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1
  },
  cardTitle: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.textPrimary
  },
  cardMeta: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  },
  barChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 76,
    gap: 5,
    paddingTop: 4
  },
  barChartRowCompact: {
    height: 60,
    gap: 3
  },
  barColumn: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end'
  },
  barTrack: {
    flex: 1,
    justifyContent: 'flex-end',
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.bgRaised
  },
  barFill: {
    width: '100%',
    borderRadius: 4
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  axisText: {
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  },
  bestDayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums']
  },
  mixTrack: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
    gap: 2,
    backgroundColor: colors.bgRaised
  },
  mixSegment: {
    height: '100%',
    borderRadius: 2
  },
  legendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    rowGap: 6
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginRight: 6
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  legendLabel: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary
  },
  legendValue: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  breakdownList: {
    gap: 0
  },
  breakdownRow: {
    paddingVertical: 8,
    gap: 6
  },
  breakdownRowSeparated: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator
  },
  breakdownHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  agentNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1
  },
  agentName: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textPrimary
  },
  breakdownRight: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums']
  },
  shareTrack: {
    height: 5,
    borderRadius: 999,
    backgroundColor: colors.bgRaised,
    overflow: 'hidden'
  },
  shareFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.accentBlue
  },
  breakdownFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  breakdownSub: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textMuted,
    fontVariant: ['tabular-nums']
  }
}))
