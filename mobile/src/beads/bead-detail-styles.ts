import { StyleSheet } from 'react-native'
import { feedback, radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

export const beadDetailStylesSheet = themedStyleSheet((colors) => ({
  flex: { flex: 1, backgroundColor: colors.bgBase },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgBase
  },
  scrollContent: { padding: spacing.lg, gap: spacing.lg },
  headerMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs + 2 },
  dot: { width: 6, height: 6, borderRadius: radii.pill },
  neutralPill: { backgroundColor: colors.bgRaised },
  neutralPillText: { color: colors.textSecondary },
  editBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xsm,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised
  },
  editBtnText: { ...type.buttonCompact, color: colors.textPrimary },
  title: { ...type.detailTitle, color: colors.textPrimary },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  actionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xsm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary
  },
  actionPrimaryText: { ...type.buttonCompact, color: colors.bgBase },
  actionSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xsm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.bgRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  actionSecondaryText: { ...type.buttonCompact, color: colors.textPrimary },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  quickChipText: { ...type.buttonCompact, color: colors.textSecondary },
  section: { gap: spacing.sm },
  sectionTitle: { ...type.sectionHeader, color: colors.textSecondary },
  bodyText: { ...type.body, color: colors.textPrimary },
  metaCard: {
    padding: spacing.md,
    borderRadius: radii.surface,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.sm
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md
  },
  metaKey: { flexDirection: 'row', alignItems: 'center', gap: spacing.xsm },
  metaKeyText: { ...type.footnote, color: colors.textMuted },
  metaValue: { ...type.footnote, color: colors.textPrimary, flexShrink: 1, textAlign: 'right' },
  labelsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    flex: 1
  },
  labelChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.mark,
    backgroundColor: colors.bgRaised
  },
  labelChipText: { ...type.meta, color: colors.textSecondary },
  closeReasonBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator,
    paddingTop: spacing.sm,
    gap: spacing.xs
  },
  disabled: { opacity: feedback.disabledOpacity }
}))

export const beadDetailSectionsStylesSheet = themedStyleSheet((colors) => ({
  section: { gap: spacing.sm },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sectionHeadingLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.xsm },
  sectionTitle: { ...type.sectionHeader, color: colors.textSecondary },
  bodyText: { ...type.body, color: colors.textPrimary },
  mutedLine: { ...type.footnote, color: colors.textMuted },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  inlineActionText: { ...type.buttonCompact, color: colors.accentBlue },
  blockerForm: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  blockerInput: { flex: 1 },
  addBtn: {
    paddingHorizontal: spacing.md,
    minHeight: 44,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  addBtnText: { ...type.buttonCompact, color: colors.bgBase },
  depGroup: { gap: spacing.xs },
  depGroupLabel: { ...type.meta, color: colors.textMuted },
  depRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.sm
  },
  depMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  depTitle: { ...type.footnote, color: colors.textPrimary, flex: 1 },
  removeBtn: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised
  },
  commentList: { gap: spacing.sm },
  commentCard: {
    padding: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.xs
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  commentAuthor: { ...type.chatAuthor, color: colors.textPrimary },
  commentTime: { ...type.meta, color: colors.textMuted },
  commentComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  commentInput: { flex: 1, minHeight: 44, maxHeight: 120 },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs
  },
  historyList: { gap: spacing.sm },
  historyCard: {
    padding: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: 3
  },
  historyTitle: { ...type.footnote, fontWeight: '600', color: colors.textPrimary },
  historyMeta: { ...type.meta, color: colors.textMuted },
  disabled: { opacity: feedback.disabledOpacity }
}))
