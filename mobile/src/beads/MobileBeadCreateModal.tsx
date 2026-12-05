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
  BEAD_TYPES,
  type BeadPriority,
  type BeadType,
  type BeadsCreateInput
} from '../../../src/shared/beads/beads-types'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { feedback, pressedStyle, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadTypeLabel } from './beads-labels'
import { beadsCommonStylesSheet } from './beads-styles'

type MobileBeadCreateModalProps = {
  visible: boolean
  onClose: () => void
  onCreate: (input: BeadsCreateInput) => Promise<void>
}

function parseCsv(raw: string): string[] {
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
}

export function MobileBeadCreateModal({ visible, onClose, onCreate }: MobileBeadCreateModalProps) {
  return (
    <BottomDrawer visible={visible} onClose={onClose} fillAvailable contentScrollable={false}>
      <CreateModalBody onClose={onClose} onCreate={onCreate} />
    </BottomDrawer>
  )
}

function CreateModalBody({
  onClose,
  onCreate
}: {
  onClose: () => void
  onCreate: (input: BeadsCreateInput) => Promise<void>
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [issueType, setIssueType] = useState<BeadType>('task')
  const [priority, setPriority] = useState<BeadPriority>(2)
  const [assignee, setAssignee] = useState('')
  const [labels, setLabels] = useState('')
  const [parent, setParent] = useState('')
  const [blocks, setBlocks] = useState('')
  const [blockedBy, setBlockedBy] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = title.trim().length > 0 && !submitting

  const handleSubmit = async () => {
    if (!canSubmit) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const parsedLabels = parseCsv(labels)
      const parsedBlocks = parseCsv(blocks)
      const parsedBlockedBy = parseCsv(blockedBy)
      await onCreate({
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        type: issueType,
        priority,
        ...(assignee.trim() ? { assignee: assignee.trim() } : {}),
        ...(parsedLabels.length > 0 ? { labels: parsedLabels } : {}),
        ...(parent.trim() ? { parent: parent.trim() } : {}),
        ...(parsedBlocks.length > 0 ? { blocks: parsedBlocks } : {}),
        ...(parsedBlockedBy.length > 0 ? { blockedBy: parsedBlockedBy } : {})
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
        title={t('beads.create.title', 'New Bead')}
        leading={{
          label: t('beads.actions.cancel', 'Cancel'),
          onPress: onClose,
          disabled: submitting
        }}
        trailing={{
          label: t('beads.actions.create', 'Create'),
          onPress: () => void handleSubmit(),
          disabled: !canSubmit,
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
            placeholder={t('beads.create.titlePlaceholder', 'Short summary of the issue')}
            placeholderTextColor={colors.textMuted}
            style={common.textInput}
            autoFocus
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.description', 'Description')}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder={t(
              'beads.create.descriptionPlaceholder',
              'Details, acceptance criteria, or context'
            )}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[common.textInput, common.multilineInput]}
          />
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
          <Text style={common.fieldLabel}>{t('beads.fields.assignee', 'Assignee')}</Text>
          <TextInput
            value={assignee}
            onChangeText={setAssignee}
            placeholder={t('beads.create.assigneePlaceholder', 'Optional owner or agent name')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={common.textInput}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.fields.labels', 'Labels')}</Text>
          <TextInput
            value={labels}
            onChangeText={setLabels}
            placeholder={t('beads.create.labelsPlaceholder', 'Comma-separated (e.g. mobile, ui)')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={common.textInput}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.create.parentIdLabel', 'Parent ID')}</Text>
          <TextInput
            value={parent}
            onChangeText={setParent}
            placeholder={t('beads.create.parentIdPlaceholder', 'Optional epic or parent bead ID')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={common.textInput}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>{t('beads.create.blocksIdsLabel', 'Blocks IDs')}</Text>
          <TextInput
            value={blocks}
            onChangeText={setBlocks}
            placeholder={t(
              'beads.create.blocksIdsPlaceholder',
              'Comma-separated bead IDs this blocks'
            )}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={common.textInput}
          />
        </View>

        <View>
          <Text style={common.fieldLabel}>
            {t('beads.create.blockedByIdsLabel', 'Blocked-by IDs')}
          </Text>
          <TextInput
            value={blockedBy}
            onChangeText={setBlockedBy}
            placeholder={t(
              'beads.create.blockedByIdsPlaceholder',
              'Comma-separated blocker bead IDs'
            )}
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
            onPress={() => void handleSubmit()}
            disabled={!canSubmit}
            style={({ pressed }) => [
              common.primaryButton,
              pressed && pressedStyle,
              !canSubmit && { opacity: feedback.disabledOpacity }
            ]}
          >
            {submitting ? <ActivityIndicator size="small" color={colors.bgBase} /> : null}
            <Text style={common.primaryButtonText}>{t('beads.actions.create', 'Create')}</Text>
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
