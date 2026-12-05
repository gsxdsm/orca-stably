import { StyleSheet } from 'react-native'
import type { BeadPriority } from '../../../src/shared/beads/beads-types'
import { radii, spacing, type, type MobilePalette } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

export function priorityColors(
  priority: BeadPriority,
  colors: MobilePalette
): { bg: string; text: string } {
  switch (priority) {
    case 0:
      return { bg: colors.diffDeletedBg, text: colors.statusRed }
    case 1:
      return { bg: colors.agentQuestionTint, text: colors.agentQuestionText }
    case 2:
      return { bg: colors.skillTokenSurface, text: colors.accentBlue }
    case 3:
      return { bg: colors.translucentFill, text: colors.textSecondary }
    case 4:
      return { bg: colors.translucentFill, text: colors.textMuted }
  }
}

export function statusColors(
  status: string,
  colors: MobilePalette
): { dot: string; bg: string; text: string } {
  switch (status) {
    case 'in_progress':
      return {
        dot: colors.agentWorking,
        bg: colors.agentQuestionTint,
        text: colors.statusAmberText
      }
    case 'blocked':
      return {
        dot: colors.statusRed,
        bg: colors.diffDeletedBg,
        text: colors.statusRed
      }
    case 'deferred':
      return {
        dot: colors.statusPurple,
        bg: colors.translucentFill,
        text: colors.statusPurple
      }
    case 'closed':
      return {
        dot: colors.agentDone,
        bg: colors.diffAddedBg,
        text: colors.statusGreen
      }
    default:
      return {
        dot: colors.accentBlue,
        bg: colors.skillTokenSurface,
        text: colors.accentBlue
      }
  }
}

export const beadsCommonStylesSheet = themedStyleSheet((colors) => ({
  screen: {
    flex: 1,
    backgroundColor: colors.bgBase
  },
  splitRow: {
    flex: 1,
    flexDirection: 'row'
  },
  pane: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.bgBase
  },
  hairlineDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle
  },
  hingeSpacer: {
    backgroundColor: colors.bgPanel
  },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  pillText: {
    ...type.badge
  },
  monoId: {
    ...type.codeDense,
    color: colors.textMuted
  },
  errorBanner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.diffDeletedBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  errorBannerText: {
    ...type.footnote,
    color: colors.statusRed,
    flex: 1
  },
  retryButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.control,
    backgroundColor: colors.bgBase
  },
  retryButtonText: {
    ...type.buttonCompact,
    color: colors.textPrimary
  },
  fieldLabel: {
    ...type.sectionHeader,
    color: colors.textSecondary,
    marginBottom: spacing.xs
  },
  textInput: {
    ...type.field,
    color: colors.textPrimary,
    backgroundColor: colors.bgRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 44
  },
  multilineInput: {
    minHeight: 92,
    textAlignVertical: 'top'
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2
  },
  selectChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xsm,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  selectChipActive: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary
  },
  selectChipText: {
    ...type.buttonCompact,
    color: colors.textSecondary
  },
  selectChipTextActive: {
    color: colors.bgBase
  },
  modalFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.md
  },
  secondaryButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.control,
    backgroundColor: colors.sheetGroup,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md
  },
  secondaryButtonText: {
    ...type.button,
    color: colors.textSecondary
  },
  primaryButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    gap: spacing.xs
  },
  primaryButtonText: {
    ...type.button,
    color: colors.bgBase
  }
}))
