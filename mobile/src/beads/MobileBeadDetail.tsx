import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View
} from 'react-native'
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Edit3,
  Play,
  RotateCcw,
  Tag,
  User
} from 'lucide-react-native'
import {
  formatBeadPriorityCode,
  formatBeadPriorityLabel,
  formatBeadRelativeTime,
  formatBeadStatusLabel,
  formatBeadTypeLabel
} from '../../../src/shared/beads/beads-display'
import {
  BEAD_PRIORITIES,
  BEAD_STATUSES,
  type BeadDetail,
  type BeadPriority,
  type BeadStatus
} from '../../../src/shared/beads/beads-types'
import { MobileStateView } from '../components/feedback/MobileStateView'
import { PickerModal, type PickerOption } from '../components/sheets/PickerModal'
import { pressedStyle, spacing } from '../theme/mobile-theme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadDetailStylesSheet } from './bead-detail-styles'
import { beadsCommonStylesSheet, priorityColors, statusColors } from './beads-styles'
import { MobileBeadDetailSections } from './MobileBeadDetailSections'

type MobileBeadDetailProps = {
  bead: BeadDetail | null
  loading: boolean
  error: string | null
  mutating: boolean
  bottomInset: number
  onRetry: () => void
  onSelectBead: (beadId: string) => void
  onEdit: () => void
  onOpenCloseModal: () => void
  onQuickStatus: (status: BeadStatus) => Promise<void>
  onQuickPriority: (priority: BeadPriority) => Promise<void>
  onReopen: () => Promise<void>
  onAddComment: (text: string) => Promise<void>
  onAddBlocker: (dependsOnId: string) => Promise<void>
  onRemoveBlocker: (dependsOnId: string) => Promise<void>
}

export function MobileBeadDetail({
  bead,
  loading,
  error,
  mutating,
  bottomInset,
  onRetry,
  onSelectBead,
  onEdit,
  onOpenCloseModal,
  onQuickStatus,
  onQuickPriority,
  onReopen,
  onAddComment,
  onAddBlocker,
  onRemoveBlocker
}: MobileBeadDetailProps) {
  const colors = useMobileColors()
  const styles = useThemedStyles(beadDetailStylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)

  const [statusPickerOpen, setStatusPickerOpen] = useState(false)
  const [priorityPickerOpen, setPriorityPickerOpen] = useState(false)

  if (loading && !bead) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color={colors.textSecondary} />
      </View>
    )
  }

  if (error && !bead) {
    return (
      <MobileStateView
        title="Could not load bead"
        message={error}
        action={{ label: 'Retry', onPress: onRetry }}
      />
    )
  }

  if (!bead) {
    return (
      <MobileStateView
        title="Select a bead"
        message="Choose an issue from the list to inspect details, dependencies, and comments."
      />
    )
  }

  const pColor = priorityColors(bead.priority, colors)
  const sColor = statusColors(bead.status, colors)

  const statusOptions: PickerOption<BeadStatus>[] = BEAD_STATUSES.map((value) => ({
    value,
    label: formatBeadStatusLabel(value)
  }))

  const priorityOptions: PickerOption<string>[] = BEAD_PRIORITIES.map((value) => ({
    value: String(value),
    label: formatBeadPriorityLabel(value)
  }))

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset + spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        {error ? (
          <View style={[common.errorBanner, { marginHorizontal: 0, marginTop: 0 }]}>
            <Text style={common.errorBannerText}>{error}</Text>
            <Pressable
              onPress={onRetry}
              style={({ pressed }) => [common.retryButton, pressed && pressedStyle]}
            >
              <Text style={common.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.headerMeta}>
          <Text style={common.monoId}>{bead.id}</Text>
          <View style={[common.pill, { backgroundColor: sColor.bg }]}>
            <View style={[styles.dot, { backgroundColor: sColor.dot }]} />
            <Text style={[common.pillText, { color: sColor.text }]}>
              {formatBeadStatusLabel(bead.status)}
            </Text>
          </View>
          <View style={[common.pill, { backgroundColor: pColor.bg }]}>
            <Text style={[common.pillText, { color: pColor.text }]}>
              {formatBeadPriorityCode(bead.priority)}
            </Text>
          </View>
          <View style={[common.pill, styles.neutralPill]}>
            <Text style={[common.pillText, styles.neutralPillText]}>
              {formatBeadTypeLabel(bead.issueType)}
            </Text>
          </View>
          <Pressable
            onPress={onEdit}
            disabled={mutating}
            accessibilityRole="button"
            accessibilityLabel="Edit bead"
            style={({ pressed }) => [
              styles.editBtn,
              pressed && pressedStyle,
              mutating && styles.disabled
            ]}
          >
            <Edit3 size={14} color={colors.textPrimary} />
            <Text style={styles.editBtnText}>Edit</Text>
          </Pressable>
        </View>

        <Text style={styles.title}>{bead.title}</Text>

        <View style={styles.actionsRow}>
          {bead.status === 'closed' ? (
            <Pressable
              onPress={() => void onReopen()}
              disabled={mutating}
              style={({ pressed }) => [
                styles.actionPrimary,
                pressed && pressedStyle,
                mutating && styles.disabled
              ]}
            >
              <RotateCcw size={15} color={colors.bgBase} />
              <Text style={styles.actionPrimaryText}>Reopen</Text>
            </Pressable>
          ) : bead.status === 'in_progress' ? (
            <>
              <Pressable
                onPress={onOpenCloseModal}
                disabled={mutating}
                style={({ pressed }) => [
                  styles.actionPrimary,
                  pressed && pressedStyle,
                  mutating && styles.disabled
                ]}
              >
                <CheckCircle2 size={15} color={colors.bgBase} />
                <Text style={styles.actionPrimaryText}>Close</Text>
              </Pressable>
              <Pressable
                onPress={() => void onQuickStatus('open')}
                disabled={mutating}
                style={({ pressed }) => [
                  styles.actionSecondary,
                  pressed && pressedStyle,
                  mutating && styles.disabled
                ]}
              >
                <Text style={styles.actionSecondaryText}>Move to Open</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => void onQuickStatus('in_progress')}
                disabled={mutating}
                style={({ pressed }) => [
                  styles.actionPrimary,
                  pressed && pressedStyle,
                  mutating && styles.disabled
                ]}
              >
                <Play size={14} color={colors.bgBase} />
                <Text style={styles.actionPrimaryText}>Start</Text>
              </Pressable>
              <Pressable
                onPress={onOpenCloseModal}
                disabled={mutating}
                style={({ pressed }) => [
                  styles.actionSecondary,
                  pressed && pressedStyle,
                  mutating && styles.disabled
                ]}
              >
                <CheckCircle2 size={15} color={colors.textPrimary} />
                <Text style={styles.actionSecondaryText}>Close</Text>
              </Pressable>
            </>
          )}

          <Pressable
            onPress={() => setStatusPickerOpen(true)}
            disabled={mutating}
            style={({ pressed }) => [
              styles.quickChip,
              pressed && pressedStyle,
              mutating && styles.disabled
            ]}
          >
            <Text style={styles.quickChipText}>Status</Text>
            <ChevronDown size={13} color={colors.textSecondary} />
          </Pressable>

          <Pressable
            onPress={() => setPriorityPickerOpen(true)}
            disabled={mutating}
            style={({ pressed }) => [
              styles.quickChip,
              pressed && pressedStyle,
              mutating && styles.disabled
            ]}
          >
            <Text style={styles.quickChipText}>{formatBeadPriorityCode(bead.priority)}</Text>
            <ChevronDown size={13} color={colors.textSecondary} />
          </Pressable>
        </View>

        {bead.description.trim().length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.bodyText}>{bead.description}</Text>
          </View>
        ) : null}

        {bead.notes.trim().length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Notes</Text>
            <Text style={styles.bodyText}>{bead.notes}</Text>
          </View>
        ) : null}

        <View style={styles.metaCard}>
          <View style={styles.metaRow}>
            <View style={styles.metaKey}>
              <User size={14} color={colors.textMuted} />
              <Text style={styles.metaKeyText}>Assignee</Text>
            </View>
            <Text style={styles.metaValue}>{bead.assignee ?? 'Unassigned'}</Text>
          </View>

          {bead.labels.length > 0 ? (
            <View style={styles.metaRow}>
              <View style={styles.metaKey}>
                <Tag size={14} color={colors.textMuted} />
                <Text style={styles.metaKeyText}>Labels</Text>
              </View>
              <View style={styles.labelsWrap}>
                {bead.labels.map((label) => (
                  <View key={label} style={styles.labelChip}>
                    <Text style={styles.labelChipText}>{label}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <View style={styles.metaKey}>
              <Clock size={14} color={colors.textMuted} />
              <Text style={styles.metaKeyText}>Created</Text>
            </View>
            <Text style={styles.metaValue}>
              {formatBeadRelativeTime(bead.createdAt) || bead.createdAt}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaKey}>
              <Clock size={14} color={colors.textMuted} />
              <Text style={styles.metaKeyText}>Updated</Text>
            </View>
            <Text style={styles.metaValue}>
              {formatBeadRelativeTime(bead.updatedAt) || bead.updatedAt}
            </Text>
          </View>

          {bead.closedAt ? (
            <View style={styles.metaRow}>
              <View style={styles.metaKey}>
                <CheckCircle2 size={14} color={colors.statusGreen} />
                <Text style={styles.metaKeyText}>Closed</Text>
              </View>
              <Text style={styles.metaValue}>
                {formatBeadRelativeTime(bead.closedAt) || bead.closedAt}
              </Text>
            </View>
          ) : null}

          {bead.closeReason ? (
            <View style={styles.closeReasonBox}>
              <Text style={styles.metaKeyText}>Close reason</Text>
              <Text style={styles.bodyText}>{bead.closeReason}</Text>
            </View>
          ) : null}
        </View>

        <MobileBeadDetailSections
          bead={bead}
          mutating={mutating}
          onSelectBead={onSelectBead}
          onAddComment={onAddComment}
          onAddBlocker={onAddBlocker}
          onRemoveBlocker={onRemoveBlocker}
        />
      </ScrollView>

      <PickerModal
        visible={statusPickerOpen}
        title="Change status"
        options={statusOptions}
        selected={
          BEAD_STATUSES.includes(bead.status as BeadStatus) ? (bead.status as BeadStatus) : 'open'
        }
        onSelect={(value) => void onQuickStatus(value)}
        onClose={() => setStatusPickerOpen(false)}
      />

      <PickerModal
        visible={priorityPickerOpen}
        title="Change priority"
        options={priorityOptions}
        selected={String(bead.priority)}
        onSelect={(value) => void onQuickPriority(Number(value) as BeadPriority)}
        onClose={() => setPriorityPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  )
}
