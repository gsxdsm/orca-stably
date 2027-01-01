import type { MobileSessionGroups } from './mobile-session-groups'
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  View,
  useWindowDimensions,
  type HostInstance,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import { composerInputStylesSheet } from '../components/composer-input/composer-input-styles'
import {
  TerminalMessageField,
  type TerminalMessageFieldController
} from '../terminal/session/input-controls/TerminalMessageField'
import { TerminalInputModeButton } from '../terminal/session/accessory-keys/TerminalInputModeButton'
import { DIM_FADE } from '../components/motion/dim-fade'
import { TextField } from '../components/composer-input/TextField'
import { MobileTerminalLiveInputStatus } from '../terminal/session/input-controls/MobileTerminalLiveInputStatus'
import {
  MobileTerminalInputActions,
  MobileTerminalKeyboardToggle,
  MobileTerminalLeadingButton
} from '../terminal/session/input-controls/MobileTerminalInputActions'
import {
  MobileSessionAccessoryKeys,
  type MobileSessionAccessoryKeysController
} from '../terminal/session/accessory-keys/MobileSessionAccessoryKeys'
import {
  MobileTerminalMoreKeysSheet,
  type MobileTerminalMoreKeysSheetController
} from '../terminal/session/accessory-keys/MobileTerminalMoreKeysSheet'
import {
  sessionCommandDockShown,
  type SessionCommandDockVisibilityState
} from './mobile-session-command-dock-shown'
import {
  useSessionTerminalKeyRail,
  type SessionTerminalKeyRailController
} from '../terminal/session/accessory-keys/use-session-terminal-key-rail'
import { terminalDockStylesSheet } from '../terminal/session/accessory-keys/terminal-dock-styles'
import { useThemedStyles } from '../theme/themed-styles'
import { AppColorScheme } from '../theme/AppColorScheme'
import { MotionView } from '../components/motion/css-transition'
import { useKeyboardFollow } from '../components/motion/keyboard-follow'
import { MobileSessionColumnContext } from './mobile-session-column'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileSessionKeyboardLift } from '../terminal/session/input-controls/use-mobile-session-keyboard-lift'
import { useLiveInputCaptureText } from '../terminal/session/input-controls/live-input-capture'
import { useKeyboardPersistingTaps } from '../platform/keyboard/keyboard-persisting-taps'
import { MobileDictationLiveContext } from '../dictation/mobile-dictation-live-context'
import { heldPressStyle } from '../platform/held-press-long-press'
import { getResponsiveLayoutMetrics } from '../layout/responsive-layout-metrics'
import { useTerminalDockPlace } from '../terminal/session/accessory-keys/use-terminal-dock-place'
import { terminalRailStylesSheet } from '../terminal/session/accessory-keys/terminal-rail-styles'
import { terminalToolbarStylesSheet } from '../terminal/session/accessory-keys/terminal-toolbar-styles'
import { useTerminalInInstalledApp } from '../terminal/session/accessory-keys/terminal-in-installed-app'
import {
  usePhoneDockExpansion,
  type PhoneDockExpansionController
} from '../terminal/session/accessory-keys/use-phone-dock-expansion'

export type MobileSessionCommandDockController = Pick<
  MobileSessionGroups,
  | 'screenLayout'
  | 'dictationSettings'
  | 'liveInput'
  | 'terminalMessageMode'
  | 'dictationControls'
  | 'terminalSend'
  | 'attachments'
  | 'presentation'
> &
  SessionTerminalKeyRailController &
  SessionCommandDockVisibilityState &
  PhoneDockExpansionController &
  MobileTerminalMoreKeysSheetController &
  MobileSessionAccessoryKeysController &
  LiveInputFieldController &
  TerminalMessageFieldController

// The key row above the input: Keys types straight into the terminal, Message writes a line and sends it.
export function MobileSessionCommandDock({
  controller: session,
  terminalHeight,
  onOverlapChange
}: {
  controller: MobileSessionCommandDockController
  terminalHeight: number
  /** How far the open keys reach up over the terminal, which lifts its output like the keyboard. */
  onOverlapChange?: (overlap: number) => void
}) {
  const { controller, inRail, keysOverField, railGround, panel } = useTerminalDockPlace(session)
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  const toolbarStyles = useThemedStyles(terminalToolbarStylesSheet)
  const railStyles = useThemedStyles(terminalRailStylesSheet)
  const offStyle = [inputStyles.disabled, DIM_FADE]
  const dockStyles = useThemedStyles(terminalDockStylesSheet)
  const rail = useSessionTerminalKeyRail(controller)
  const live = useContext(MobileDictationLiveContext)
  const keyboardLift = useMobileSessionKeyboardLift(
    controller.presentation.dockBottomInset,
    useContext(MobileSessionColumnContext)
  )
  const follow = useKeyboardFollow(keyboardLift)
  // The field's ✕, which the held mic may be released over.
  const dictationCancelRef = useRef<HostInstance>(null)
  // The mic and attach buttons keep the field focused, like the key row: a closing keyboard ends a held mic.
  const keepsKeyboard = useKeyboardPersistingTaps('always')
  // The installed app on a phone-class window gets the fixed bar (its sessions run as the page in
  // its WebView, so Platform.OS is 'web' there); tablets keep the scrolling row.
  const windowSize = useWindowDimensions()
  const phoneBar =
    useTerminalInInstalledApp() &&
    !getResponsiveLayoutMetrics(windowSize.width, windowSize.height).isTabletLayout
  const { insets } = controller.screenLayout
  const { liveInputHiddenRef, liveInputRef, canSend } = controller.liveInput
  const { terminalMessageMode, messageInputRef } = controller.terminalMessageMode
  const dockShown = sessionCommandDockShown(controller)
  const fieldHidden = phoneBar && !rail.keysInRail && !inRail && !keysOverField
  const pillShown = fieldHidden || keysOverField || inRail
  const [ownWidth, setOwnWidth] = useState(0)
  const dockWidth = fieldHidden ? windowSize.width - insets.left - insets.right : ownWidth
  useLayoutEffect(() => {
    liveInputHiddenRef.current = dockShown && fieldHidden && !terminalMessageMode
    return () => {
      liveInputHiddenRef.current = false
    }
  }, [terminalMessageMode, dockShown, liveInputHiddenRef, fieldHidden])
  const expansion = usePhoneDockExpansion({
    controller,
    enabled: pillShown,
    terminalHeight,
    width: dockWidth,
    keyboardLift,
    fieldShown: !fieldHidden
  })
  const overlap = expansion.height ?? 0
  useLayoutEffect(() => {
    onOverlapChange?.(overlap)
  }, [onOverlapChange, overlap])
  const { dictationMode, dictationEnabled } = controller.dictationSettings
  const {
    dictation,
    liveDictationText,
    messageDictationText,
    cancelDictation,
    handleDictationToggle,
    handleDictationPressIn,
    handleDictationPressOut
  } = controller.dictationControls
  const { isAttaching, isAttachmentBusy, attachImage } = controller.attachments
  useLayoutEffect(() => {
    // Switching to a terminal in the other mode moves the keyboard to the field that is shown.
    const hidden = terminalMessageMode ? liveInputRef : messageInputRef
    if (hidden?.current?.isFocused()) {
      const visible = terminalMessageMode ? messageInputRef : liveInputRef
      visible?.current?.focus()
    }
  }, [liveInputRef, messageInputRef, terminalMessageMode])
  if (!dockShown) {
    return null
  }
  const dictating =
    dictation.isStarting ||
    dictation.isRecording ||
    dictation.isProcessing ||
    live?.failureReason != null
  const liveStatus = (
    <MobileTerminalLiveInputStatus
      dictation={dictation}
      cancelRef={dictationCancelRef}
      dictationMode={dictationMode}
      heard={liveDictationText}
      isAttaching={isAttaching}
    />
  )
  const mic = (buttonStyle: StyleProp<ViewStyle>) => (
    <MobileTerminalInputActions
      canSend={canSend}
      dictation={dictation}
      dictationMode={dictationMode}
      dictationEnabled={dictationEnabled}
      buttonStyle={buttonStyle}
      dictationCancelRef={dictationCancelRef}
      disabledButtonStyle={offStyle}
      onDictationToggle={handleDictationToggle}
      onDictationPressIn={handleDictationPressIn}
      onDictationPressOut={handleDictationPressOut}
      onDictationCancel={cancelDictation}
    />
  )
  const pillButton = inRail ? [toolbarStyles.item, railStyles.item] : inputStyles.ghostButton
  const leading = (
    <>
      <MobileTerminalLeadingButton
        canSend={canSend && !isAttachmentBusy}
        isAttaching={isAttaching}
        keyboardUp={keyboardLift > 0}
        dictating={dictating}
        buttonStyle={inputStyles.controlButton}
        disabledButtonStyle={offStyle}
        onAttachImage={() => void attachImage('library')}
        onAttachFile={() => void attachImage('files')}
        onDismissKeyboard={controller.terminalSend.dismissSoftwareKeyboard}
      />
      {fieldHidden ? <TerminalInputModeButton controller={controller} iconOnly /> : null}
    </>
  )
  const shown = (visible: boolean) => ({
    style: visible ? undefined : dockStyles.hiddenField,
    pointerEvents: visible ? ('auto' as const) : ('none' as const),
    'aria-hidden': !visible,
    accessibilityElementsHidden: !visible,
    importantForAccessibility: visible ? ('auto' as const) : ('no-hide-descendants' as const)
  })
  const liveField = (
    <LiveInputField
      controller={controller}
      hidden={Boolean(terminalMessageMode)}
      onFocus={expansion.cancelAwait}
      trailing={fieldHidden || terminalMessageMode ? null : liveStatus}
    />
  )
  return (
    <MotionView
      style={[
        dockStyles.dock,
        { paddingBottom: insets.bottom },
        fieldHidden && { paddingLeft: insets.left, paddingRight: insets.right },
        railGround !== null && { backgroundColor: railGround },
        follow
      ]}
      onLayout={(event) => setOwnWidth(event.nativeEvent.layout.width)}
    >
      {(!pillShown || expansion.sheetScope !== null) && (
        <AppColorScheme>
          <MobileTerminalMoreKeysSheet
            key={pillShown ? expansion.sheetScope : 'row-or-rail'}
            controller={controller}
            visible={pillShown ? expansion.sheetVisible : rail.moreKeysVisible}
            besideRail={rail.keysInRail}
            phoneBar={pillShown || phoneBar}
            onClose={pillShown ? expansion.collapse : rail.closeMoreKeys}
          />
        </AppColorScheme>
      )}
      {rail.keysInRail ? null : (
        <MobileSessionAccessoryKeys
          controller={controller}
          variant={pillShown ? 'phoneBar' : 'row'}
          onMoreKeys={pillShown ? expansion.toggle : rail.openMoreKeys}
          dockHeight={expansion.height}
          onCollapseDock={expansion.collapse}
          toolbar={
            pillShown
              ? {
                  trailing: (
                    <View
                      // Around a field that shows, the strip or the pill keeps the keyboard.
                      ref={fieldHidden && !terminalMessageMode ? keepsKeyboard : undefined}
                      style={inRail ? railStyles.trailing : dockStyles.toolbarTrailing}
                    >
                      <TerminalInputModeButton controller={controller} iconOnly />
                      {mic(
                        inRail && dictationMode === 'hold'
                          ? [pillButton, heldPressStyle]
                          : pillButton
                      )}
                      <MobileTerminalKeyboardToggle
                        canSend={canSend}
                        keyboardUp={keyboardLift > 0}
                        buttonStyle={pillButton}
                        disabledButtonStyle={offStyle}
                        onShowKeyboard={controller.liveInput.focusLiveInput}
                        onDismissKeyboard={controller.terminalSend.dismissSoftwareKeyboard}
                      />
                    </View>
                  ),
                  status: liveStatus,
                  statusShown: fieldHidden && (dictating || isAttaching),
                  width: dockWidth,
                  maxPadBottom: fieldHidden ? terminalHeight : terminalHeight - keyboardLift,
                  rail: inRail,
                  panel
                }
              : undefined
          }
        />
      )}
      <View ref={fieldHidden && !terminalMessageMode ? undefined : keepsKeyboard}>
        {fieldHidden ? (
          // The field still takes every keystroke and IME composition; the toolbar replaces its face.
          <View style={dockStyles.hiddenLiveField} pointerEvents="none">
            {liveField}
          </View>
        ) : (
          <View {...shown(!terminalMessageMode)}>
            <View style={dockStyles.inputBar}>
              {terminalMessageMode ? null : leading}
              {liveField}
              {terminalMessageMode || pillShown ? null : mic(inputStyles.controlButton)}
            </View>
          </View>
        )}
        <View {...shown(Boolean(terminalMessageMode))}>
          <TerminalMessageField
            controller={controller}
            actions={terminalMessageMode ? mic(inputStyles.controlButton) : null}
            leading={terminalMessageMode ? leading : null}
            status={
              terminalMessageMode ? (
                <MobileTerminalLiveInputStatus
                  dictation={dictation}
                  cancelRef={dictationCancelRef}
                  dictationMode={dictationMode}
                  heard={messageDictationText}
                  isAttaching={isAttaching}
                />
              ) : null
            }
          />
        </View>
      </View>
    </MotionView>
  )
}

type LiveInputFieldController = Pick<
  MobileSessionGroups,
  'liveInputDraft' | 'liveInput' | 'terminalSend' | 'dockKeys'
>

// Only this field reads the typed text, so a keystroke re-renders it and not the dock or session.
function LiveInputField({
  controller,
  hidden,
  onFocus,
  trailing
}: {
  controller: LiveInputFieldController
  hidden: boolean
  onFocus: () => void
  trailing: ReactNode
}) {
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  const t = useMobileTranslation()
  const { liveInputCapture } = controller.liveInputDraft
  const { handleLiveInputChange, handleLiveInputKeyPress, liveInputRef, canSend } =
    controller.liveInput
  const { bindLiveInputField, submitLiveInput } = controller.terminalSend
  const { dockKeys } = controller
  const text = useLiveInputCaptureText(liveInputCapture)
  return (
    <TextField
      inputRef={bindLiveInputField}
      // The chat field's face for the placeholder and the line too: switching faces on the first
      // character would land mid-composition for an IME.
      style={inputStyles.pillField}
      trailing={trailing}
      value={text}
      onFocus={onFocus}
      onChange={(event) => {
        // A held Shift, Ctrl or Alt on the key row or the Duo rail turns the next typed letter into a combo.
        if (!dockKeys.interceptTypedCharacter(text, event.nativeEvent.text, liveInputRef)) {
          handleLiveInputChange(event)
        }
      }}
      onKeyPress={handleLiveInputKeyPress}
      onSubmitEditing={submitLiveInput}
      placeholder={t('session.commandDock.typeIntoTerminal', 'Type into terminal')}
      accessibilityLabel={t('session.commandDock.liveInputLabel', 'Live terminal input')}
      accessibilityHint={t(
        'session.commandDock.liveInputHint',
        'Typed text is sent directly to the active terminal'
      )}
      showSoftInputOnFocus
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      smartInsertDelete={false}
      // Why: iOS textContentType overrides autoComplete and can narrow the keyboard; keep IME switching available.
      autoComplete="off"
      // Why: ASCII-only keyboard types hide non-Latin IMEs.
      keyboardType="default"
      returnKeyType="default"
      blurOnSubmit={false}
      editable={canSend}
      tabIndex={hidden ? -1 : 0}
      importantForAutofill="no"
    />
  )
}
