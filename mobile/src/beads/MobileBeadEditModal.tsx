import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View
} from 'react-native'
import { formatBeadPriorityCode } from '../../../src/shared/beads/beads-display'
import {
  BEAD_PRIORITIES,
  BEAD_STATUSES,
  BEAD_TYPES,
  type BeadDetail,
  type BeadPriority,
  type BeadStatus,
  type BeadsUpdateInput
} from '../../../src/shared/beads/beads-types'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { feedback, pressedStyle, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadStatusLabel, beadTypeLabel } from './beads-labels'
import { beadsCommonStylesSheet } from './beads-styles'

type MobileBeadEditModalProps = {
  visible: boolean
  bead: BeadDetail | null
  onClose: () => void
  onSave: (input: BeadsUpdateInput) => Promise<void>
}

function parseLabels(raw: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      result.push(trimmed)
    }
  }
  return result
}

export function MobileBeadEditModal({ visible, bead, onClose, onSave }: MobileBeadEditModalProps) {
  return (
    <BottomDrawer
      visible={visible && bead !== null}
      onClose={onClose}
      fillAvailable
      contentScrollable={false}
    >
      {bead ? <EditModalBody key={bead.id} bead={bead} onClose={onClose} onSave={onSave} /> : null}
    </BottomDrawer>
  )
}

function EditModalBody({
  bead,
  onClose,
  onSave
}: {
  bead: BeadDetail
  onClose: () => void
  onSave: (input: BeadsUpdateInput) => Promise<void>
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)

  const [title, setTitle] = useState(bead.title)
  const [description, setDescription] = useState(bead.description)
  const [notes, setNotes] = useState(bead.notes)
  const [status, setStatus] = useState<BeadStatus>(
    BEAD_STATUSES.includes(bead.status as BeadStatus) ? (bead.status as BeadStatus) : 'open'
  )
  const [priority, setPriority] = useState<BeadPriority>(bead.priority)
  const [issueType, setIssueType] = useState<string>(bead.issueType || 'task')
  const [assignee, setAssignee] = useState(bead.assignee ?? '')
  const [labelsInput, setLabelsInput] = useState(bead.labels.join(', '))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSave = title.trim().length > 0 && !submitting

  const handleSave = async () => {
    if (!canSave) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const nextLabels = parseLabels(labelsInput)
      const prevSet = new Set(bead.labels)
      const nextSet = new Set(nextLabels)
      const addLabels = nextLabels.filter((label) => !prevSet.has(label))
      const removeLabels = bead.labels.filter((label) => !nextSet.has(label))

      await onSave({
        id: bead.id,
        title: title.trim(),
        description,
        notes,
        status,
        priority,
        type: issueType,
        assignee: assignee.trim(),
        ...(addLabels.length > 0 ? { addLabels } : {}),
        ...(removeLabels.length > 0 ? { removeLabels } : {})
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SheetHeader
        title={t('beads.edit.title', 'Edit {{id}}', { id: bead.id })}
        leading={{
          label: t('beads.actions.cancel', 'Cancel'),
          onPress: onClose,
          disabled: submitting
        }}
        trailing={{
          label: t('beads.actions.save', 'Save'),
          onPress: () => void handleSave(),
          disabled: !canSave,
          busy: submitting
        }}
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        {error ? (
          <View style={[common.errorBanner, { marginHorizontal: 0, marginTop: 0 }]}>
            <Text style={common.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.titleRequired', 'Title *')}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t('beads.edit.titlePlaceholder', 'Issue title')}
            placeholderTextColor={colors.textMuted}
            style={common.textInput}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.description', 'Description')}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder={t('beads.edit.descriptionPlaceholder', 'Description')}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[common.textInput, common.multilineInput]}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.notes', 'Notes')}</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder={t('beads.edit.notesPlaceholder', 'Working notes or findings')}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[common.textInput, common.multilineInput]}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.status', 'Status')}</Text>
          <View style={common.chipRow}>
            {BEAD_STATUSES.map((option) => {
              const active = option === status
              return (
                <Pressable
                  key={option}
                  onPress={() => setStatus(option)}
                  style={({ pressed }) => [
                    common.selectChip,
                    active && common.selectChipActive,
                    pressed && pressedStyle
                  ]}
                >
                  <Text style={[common.selectChipText, active && common.selectChipTextActive]}>
                    {beadStatusLabel(t, option)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.priority', 'Priority')}</Text>
          <View style={common.chipRow}>
            {BEAD_PRIORITIES.map((option) => {
              const active = option === priority
              return (
                <Pressable
                  key={option}
                  onPress={() => setPriority(option)}
                  style={({ pressed }) => [
                    common.selectChip,
                    active && common.selectChipActive,
                    pressed && pressedStyle
                  ]}
                >
                  <Text style={[common.selectChipText, active && common.selectChipTextActive]}>
                    {formatBeadPriorityCode(option)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.type', 'Type')}</Text>
          <View style={common.chipRow}>
            {BEAD_TYPES.map((option) => {
              const active = option === issueType
              return (
                <Pressable
                  key={option}
                  onPress={() => setIssueType(option)}
                  style={({ pressed }) => [
                    common.selectChip,
                    active && common.selectChipActive,
                    pressed && pressedStyle
                  ]}
                >
                  <Text style={[common.selectChipText, active && common.selectChipTextActive]}>
                    {beadTypeLabel(t, option)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.assignee', 'Assignee')}</Text>
          <TextInput
            value={assignee}
            onChangeText={setAssignee}
            placeholder={t('beads.fields.unassigned', 'Unassigned')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={common.textInput}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.labels', 'Labels')}</Text>
          <TextInput
            value={labelsInput}
            onChangeText={setLabelsInput}
            placeholder={t('beads.edit.labelsPlaceholder', 'Comma-separated labels')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={common.textInput}
          />
        </View>

        <View style={common.modalFooter}>
          <Pressable
            onPress={onClose}
            disabled={submitting}
            style={({ pressed }) => [common.secondaryButton, pressed && pressedStyle]}
          >
            <Text style={common.secondaryButtonText}>{t('beads.actions.cancel', 'Cancel')}</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleSave()}
            disabled={!canSave}
            style={({ pressed }) => [
              common.primaryButton,
              pressed && pressedStyle,
              !canSave && { opacity: feedback.disabledOpacity }
            ]}
          >
            {submitting ? <ActivityIndicator size="small" color={colors.bgBase} /> : null}
            <Text style={common.primaryButtonText}>{t('beads.actions.save', 'Save')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  flex: {
    flex: 1
  },
  form: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md
  }
}))
