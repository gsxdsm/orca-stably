import { useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View
} from 'react-native'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { SheetHeader } from '../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { feedback, pressedStyle, spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadsCommonStylesSheet } from './beads-styles'

type MobileBeadCloseModalProps = {
  visible: boolean
  beadId: string | null
  onClose: () => void
  onConfirmClose: (reason?: string) => Promise<void>
}

export function MobileBeadCloseModal({
  visible,
  beadId,
  onClose,
  onConfirmClose
}: MobileBeadCloseModalProps) {
  return (
    <BottomDrawer visible={visible && beadId !== null} onClose={onClose}>
      {beadId ? (
        <CloseModalBody
          key={beadId}
          beadId={beadId}
          onClose={onClose}
          onConfirmClose={onConfirmClose}
        />
      ) : null}
    </BottomDrawer>
  )
}

function CloseModalBody({
  beadId,
  onClose,
  onConfirmClose
}: {
  beadId: string
  onClose: () => void
  onConfirmClose: (reason?: string) => Promise<void>
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleConfirm = async () => {
    if (submitting) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await onConfirmClose(reason.trim() || undefined)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SheetHeader title={t('beads.close.title', 'Close {{id}}', { id: beadId })} />
      <View style={styles.body}>
        {error ? (
          <View style={[common.errorBanner, { marginHorizontal: 0, marginTop: 0 }]}>
            <Text style={common.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        <View>
          <Text style={common.fieldLabel}>
            {t('beads.close.reasonLabel', 'Close reason (optional)')}
          </Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder={t(
              'beads.close.reasonPlaceholder',
              "Fixed in commit, duplicate, won't fix…"
            )}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[common.textInput, common.multilineInput]}
            autoFocus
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
            onPress={() => void handleConfirm()}
            disabled={submitting}
            style={({ pressed }) => [
              common.primaryButton,
              pressed && pressedStyle,
              submitting && { opacity: feedback.disabledOpacity }
            ]}
          >
            {submitting ? <ActivityIndicator size="small" color={colors.bgBase} /> : null}
            <Text style={common.primaryButtonText}>{t('beads.close.submit', 'Close bead')}</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  body: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md
  }
}))
