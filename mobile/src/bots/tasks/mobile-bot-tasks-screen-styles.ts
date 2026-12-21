import { StyleSheet } from 'react-native'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

export const mobileBotTasksScreenStylesSheet = themedStyleSheet((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.bgBase
  },
  singlePane: {
    flex: 1
  },
  splitRow: {
    flex: 1,
    flexDirection: 'row'
  },
  masterPane: {
    width: 380,
    maxWidth: '45%',
    minWidth: 320,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.borderSubtle,
    backgroundColor: colors.bgBase
  },
  detailWrap: {
    flex: 1,
    backgroundColor: colors.sheetSurface
  },
  emptyDetail: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl
  },
  selectedRowWrap: {
    backgroundColor: colors.translucentFill,
    borderRadius: radii.surface
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    gap: spacing.sm
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
    minWidth: 0
  },
  headerTitle: {
    ...type.pageTitle,
    color: colors.textPrimary,
    flexShrink: 1
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0
  },
  list: {
    flex: 1
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: spacing.md
  }
}))
