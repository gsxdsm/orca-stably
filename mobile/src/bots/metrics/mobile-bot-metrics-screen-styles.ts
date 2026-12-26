import { StyleSheet } from 'react-native'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

export const mobileBotMetricsScreenStylesSheet = themedStyleSheet((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.bgBase
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator
  },
  headerLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    minWidth: 0
  },
  headerTitle: {
    ...type.pageTitle,
    color: colors.textPrimary,
    flexShrink: 1
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  tabBarWrap: {
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    paddingBottom: 2,
    backgroundColor: colors.bgBase
  },
  filterBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    backgroundColor: colors.bgBase
  },
  filterBarContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    gap: 6,
    alignItems: 'center'
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  pillActive: {
    backgroundColor: colors.accentBlue,
    borderColor: colors.accentBlue
  },
  pillText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '500',
    color: colors.textSecondary
  },
  pillTextActive: {
    color: colors.onAccent,
    fontWeight: '600'
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    padding: spacing.md,
    gap: 12
  },
  scrollContentCompact: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 10
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.statusAmber
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary
  },
  kpiGrid: {
    gap: 8
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8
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
  emptyInlineText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted
  },
  botRow: {
    paddingVertical: 9,
    gap: 7
  },
  botRowPressed: {
    opacity: 0.72
  },
  rowSeparated: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator
  },
  botRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  botRowInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2
  },
  botNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  botName: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1
  },
  hostBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: colors.bgRaised,
    maxWidth: 110
  },
  hostBadgeText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: colors.textSecondary
  },
  botSubline: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums']
  },
  botRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  botTotalCount: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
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
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 7
  },
  hostLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 1
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4
  },
  hostName: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    flexShrink: 1
  },
  hostMeta: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums']
  },
  orcaStatsRow: {
    flexDirection: 'row'
  },
  orcaStatCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 4,
    paddingHorizontal: 4
  },
  orcaStatDivided: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.separator
  },
  orcaStatValue: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  orcaStatLabel: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textSecondary
  }
}))
