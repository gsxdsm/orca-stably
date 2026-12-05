import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { GitBranch, MessageSquare, User } from 'lucide-react-native'
import {
  formatBeadPriorityCode,
  formatBeadRelativeTime
} from '../../../src/shared/beads/beads-display'
import type { BeadSummary } from '../../../src/shared/beads/beads-types'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { pressedStyle, radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadStatusLabel, beadTypeLabel } from './beads-labels'
import { beadsCommonStylesSheet, priorityColors, statusColors } from './beads-styles'

type MobileBeadRowProps = {
  bead: BeadSummary
  selected: boolean
  onPress: (beadId: string) => void
}

export const MobileBeadRow = memo(function MobileBeadRow({
  bead,
  selected,
  onPress
}: MobileBeadRowProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)
  const pColor = priorityColors(bead.priority, colors)
  const sColor = statusColors(bead.status, colors)
  const visibleLabels = bead.labels.slice(0, 3)
  const depTotal = bead.dependencyCount + bead.dependentCount
  const updatedLabel = formatBeadRelativeTime(bead.updatedAt)

  return (
    <Pressable
      onPress={() => onPress(bead.id)}
      accessibilityRole="button"
      accessibilityLabel={`${bead.id} ${bead.title}`}
      style={({ pressed }) => [styles.row, selected && styles.rowSelected, pressed && pressedStyle]}
    >
      <View style={styles.topMeta}>
        <Text style={common.monoId} numberOfLines={1}>
          {bead.id}
        </Text>
        <View style={[common.pill, { backgroundColor: pColor.bg }]}>
          <Text style={[common.pillText, { color: pColor.text }]}>
            {formatBeadPriorityCode(bead.priority)}
          </Text>
        </View>
        <View style={[common.pill, styles.typePill]}>
          <Text style={[common.pillText, styles.typePillText]}>
            {beadTypeLabel(t, bead.issueType)}
          </Text>
        </View>
        <View style={styles.statusInline}>
          <View style={[styles.statusDot, { backgroundColor: sColor.dot }]} />
          <Text style={[styles.statusText, { color: sColor.text }]} numberOfLines={1}>
            {beadStatusLabel(t, bead.status)}
          </Text>
        </View>
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {bead.title}
      </Text>

      <View style={styles.bottomMeta}>
        {bead.assignee ? (
          <View style={styles.metaChip}>
            <User size={12} color={colors.textMuted} />
            <Text style={styles.metaText} numberOfLines={1}>
              {bead.assignee}
            </Text>
          </View>
        ) : null}

        {visibleLabels.map((label) => (
          <View key={label} style={styles.labelChip}>
            <Text style={styles.labelChipText} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}

        <View style={styles.trailingMeta}>
          {depTotal > 0 ? (
            <View style={styles.metaChip}>
              <GitBranch size={12} color={colors.textMuted} />
              <Text style={styles.metaText}>{depTotal}</Text>
            </View>
          ) : null}
          {bead.commentCount > 0 ? (
            <View style={styles.metaChip}>
              <MessageSquare size={12} color={colors.textMuted} />
              <Text style={styles.metaText}>{bead.commentCount}</Text>
            </View>
          ) : null}
          {updatedLabel ? <Text style={styles.metaText}>{updatedLabel}</Text> : null}
        </View>
      </View>
    </Pressable>
  )
})

const stylesSheet = themedStyleSheet((colors) => ({
  row: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
    backgroundColor: colors.bgBase,
    gap: spacing.xsm
  },
  rowSelected: {
    backgroundColor: colors.skillTokenSurface
  },
  topMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2
  },
  typePill: {
    backgroundColor: colors.bgRaised
  },
  typePillText: {
    color: colors.textSecondary
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto'
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill
  },
  statusText: {
    ...type.badge
  },
  title: {
    ...type.rowTitle,
    fontWeight: '600',
    color: colors.textPrimary
  },
  bottomMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3
  },
  metaText: {
    ...type.meta,
    color: colors.textMuted
  },
  labelChip: {
    paddingHorizontal: spacing.xsm,
    paddingVertical: 2,
    borderRadius: radii.mark,
    backgroundColor: colors.bgRaised
  },
  labelChipText: {
    ...type.meta,
    color: colors.textSecondary
  },
  trailingMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginLeft: 'auto'
  }
}))
