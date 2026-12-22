import { StyleSheet } from 'react-native'
import { spacing, type, typography, radii } from '../theme/mobile-theme'
import { LIST_ROW_PADDING } from '../components/list/ListGroup'
import { themedStyleSheet } from '../theme/themed-styles'

export const stylesSheet = themedStyleSheet((colors) => ({
  // A grouped page, as Settings and Edit computer are: sheetGroup groups on the grey page.
  container: {
    flex: 1,
    backgroundColor: colors.groupedPage
  },
  bar: { backgroundColor: colors.groupedPage },
  scroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm
  },
  // Settings' note under a group: 13/18 secondary at the rows' text edge.
  groupNote: {
    ...type.footnote,
    color: colors.textSecondary,
    paddingHorizontal: LIST_ROW_PADDING,
    paddingTop: spacing.sm
  },
  section: {
    marginBottom: spacing.xl
  },
  offlineBanner: {
    paddingBottom: spacing.sm
  },
  // On a screen, not a sheet: one step above the page, as the other screen groups are.
  group: {
    backgroundColor: colors.bgPanel
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm
  },
  sectionHeading: {
    fontSize: typography.metaSize,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  card: {
    backgroundColor: colors.bgPanel,
    borderRadius: radii.surface,
    overflow: 'hidden'
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md + 2
  },
  rowPressed: {
    backgroundColor: colors.bgRaised
  },
  rowMain: {
    flex: 1,
    gap: 4
  },
  // Reserve trailing width so selected checkmark cannot squeeze active usage bars relative to other rows.
  rowTrailing: {
    width: 24,
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginLeft: spacing.sm
  },
  rowTitle: {
    fontSize: typography.bodySize,
    fontWeight: '500',
    color: colors.textPrimary
  },
  rowSubtitle: {
    fontSize: typography.metaSize,
    color: colors.textSecondary
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
    marginHorizontal: spacing.md
  },
  usageRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: 4
  },
  usageStack: {
    gap: spacing.sm,
    marginTop: 4
  },
  errorText: {
    fontSize: typography.metaSize,
    color: colors.statusRed
  },
  placeholder: {
    paddingVertical: spacing.xl * 2,
    alignItems: 'center',
    gap: spacing.sm
  },
  placeholderText: {
    fontSize: typography.bodySize,
    color: colors.textSecondary
  },
  footerHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm
  },
  fetchingDetail: {
    alignItems: 'flex-start',
    marginTop: spacing.xs
  }
}))
