import { StyleSheet } from 'react-native'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

export const mobileBotTokensStylesSheet = themedStyleSheet((colors) => ({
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
  row: {
    paddingVertical: 9,
    gap: 6
  },
  rowPressed: {
    opacity: 0.72
  },
  rowSeparated: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  rowTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1
  },
  rowSub: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums']
  },
  hostBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: colors.bgRaised,
    maxWidth: 105
  },
  hostBadgeText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: colors.textSecondary
  },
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
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  rightValue: {
    fontSize: 14,
    lineHeight: 19,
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
  shareFill: {
    height: '100%',
    borderRadius: 999
  },
  emptyInlineText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted
  }
}))
