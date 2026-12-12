import { useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  Platform,
  View,
  useWindowDimensions,
  type HostInstance,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming
} from 'react-native-reanimated'
import { composerInputStylesSheet } from '../components/composer-input/composer-input-styles'
import { tuiAgentDisplayName } from '../../../src/shared/agent-launch/catalog/tui-agent-display-names'
import { MessageBox } from '../components/composer-input/MessageBox'
import { MobileNativeChatStopButton } from './native-chat/input/MobileNativeChatStopButton'
import {
  isMobileTerminalTabRunningAgent,
  resolveMobileTerminalTabOwnedAgentId
} from './tabs/mobile-terminal-tab-agent'
import { TerminalInputModeButton } from '../terminal/session/accessory-keys/TerminalInputModeButton'
import { TextField } from '../components/composer-input/TextField'
import { MobileTerminalLiveInputStatus } from '../terminal/session/input-controls/MobileTerminalLiveInputStatus'
import {
  MobileTerminalInputActions,
  MobileTerminalKeyboardToggle,
  MobileTerminalLeadingButton
} from '../terminal/session/input-controls/MobileTerminalInputActions'
import { MobileSessionAccessoryKeys } from '../terminal/session/accessory-keys/MobileSessionAccessoryKeys'
import { MobileTerminalMoreKeysSheet } from '../terminal/session/accessory-keys/MobileTerminalMoreKeysSheet'
import { sessionCommandDockShown } from './mobile-session-command-dock-shown'
import { useSessionTerminalKeyRail } from '../terminal/session/accessory-keys/use-session-terminal-key-rail'
import { terminalDockStylesSheet } from '../terminal/session/accessory-keys/terminal-dock-styles'
import { useThemedStyles } from '../theme/themed-styles'
import { SHEET_CURVE } from '../components/motion/sheet-motion-values'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { MobileSessionController } from './use-mobile-session-controller'
import { useMobileSessionKeyboardLift } from '../terminal/session/input-controls/use-mobile-session-keyboard-lift'
import { useLiveInputCaptureText } from '../terminal/session/input-controls/live-input-capture'
import { useKeyboardPersistingTaps } from '../platform/keyboard/keyboard-persisting-taps'
import { MobileDictationLiveContext } from '../dictation/mobile-dictation-live-context'
import { getResponsiveLayoutMetrics } from '../layout/responsive-layout-metrics'
import { useTerminalInInstalledApp } from '../terminal/session/accessory-keys/terminal-in-installed-app'
import { usePhoneDockExpansion } from '../terminal/session/accessory-keys/use-phone-dock-expansion'

// Native iOS reports the lift as the keyboard starts its 250 ms move; Android and the page (even on an iPhone) report it once it has landed.
const IOS_KEYBOARD_MOTION_MS = 250

const ESC = '\x1b'

// The key row above the input: Keys types straight into the terminal, Message writes a line and sends it.
export function MobileSessionCommandDock({
  controller,
  terminalHeight,
  onOverlapChange
}: {
  controller: MobileSessionController
  terminalHeight: number
  /** How far the open keys reach up over the terminal, which lifts its output like the keyboard. */
  onOverlapChange?: (overlap: number) => void
}) {
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  const dockStyles = useThemedStyles(terminalDockStylesSheet)
  const rail = useSessionTerminalKeyRail(controller)
  const live = useContext(MobileDictationLiveContext)
  const keyboardLift = useMobileSessionKeyboardLift(controller.dockBottomInset)
  // Ride the keyboard's curve instead of jumping to where it will stop.
  const lift = useSharedValue(keyboardLift)
  useEffect(() => {
    lift.value = withTiming(keyboardLift, {
      duration: Platform.OS === 'ios' ? IOS_KEYBOARD_MOTION_MS : 0,
      easing: Easing.bezier(...SHEET_CURVE)
    })
  }, [keyboardLift, lift])
  // The page build has no worklet plugin, so the style names what it reads.
  const liftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.value }] }), [lift])
  // The field's ✕, which the held mic may be released over.
  const dictationCancelRef = useRef<HostInstance>(null)
  // The mic and attach buttons keep the field focused, like the key row: a closing keyboard ends a held mic.
  const keepsKeyboard = useKeyboardPersistingTaps('always')
  const keepsToolbarKeyboard = useKeyboardPersistingTaps('always')
  // The installed app on a phone-class window gets the fixed bar (its sessions run as the page in
  // its WebView, so Platform.OS is 'web' there); tablets keep the scrolling row.
  const windowSize = useWindowDimensions()
  const phoneBar =
    useTerminalInInstalledApp() &&
    !getResponsiveLayoutMetrics(windowSize.width, windowSize.height).isTabletLayout
  const { insets, liveInputHiddenRef } = controller
  const dockShown = sessionCommandDockShown(controller)
  const phoneDock = phoneBar && !rail.keysInRail
  useLayoutEffect(() => {
    liveInputHiddenRef.current = dockShown && phoneDock
    return () => {
      liveInputHiddenRef.current = false
    }
  }, [dockShown, liveInputHiddenRef, phoneDock])
  const expansion = usePhoneDockExpansion({
    controller,
    enabled: phoneDock,
    terminalHeight,
    width: windowSize.width - insets.left - insets.right,
    keyboardLift
  })
  const overlap = expansion.height ?? 0
  useLayoutEffect(() => {
    onOverlapChange?.(overlap)
  }, [onOverlapChange, overlap])
  const {
    dictationMode,
    dictationEnabled,
    canSend,
    dictation,
    liveDictationText,
    cancelDictation,
    handleDictationToggle,
    handleDictationPressIn,
    handleDictationPressOut,
    isAttaching,
    isAttachmentBusy,
    attachImage,
    terminalMessageMode,
    liveInputRef,
    messageInputRef,
    messageDictationText
  } = controller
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
      disabledButtonStyle={inputStyles.disabled}
      onDictationToggle={handleDictationToggle}
      onDictationPressIn={handleDictationPressIn}
      onDictationPressOut={handleDictationPressOut}
      onDictationCancel={cancelDictation}
    />
  )
  const liveField = (
    <LiveInputField
      controller={controller}
      hidden={terminalMessageMode}
      onFocus={expansion.cancelAwait}
      trailing={phoneDock || terminalMessageMode ? null : liveStatus}
    />
  )
  const leading = (
    <>
      <MobileTerminalLeadingButton
        canSend={canSend && !isAttachmentBusy}
        isAttaching={isAttaching}
        keyboardUp={keyboardLift > 0}
        dictating={dictating}
        buttonStyle={inputStyles.controlButton}
        disabledButtonStyle={inputStyles.disabled}
        onAttachImage={() => void attachImage('library')}
        onAttachFile={() => void attachImage('files')}
        onDismissKeyboard={controller.dismissSoftwareKeyboard}
      />
      {phoneDock ? <TerminalInputModeButton controller={controller} iconOnly /> : null}
    </>
  )
  const shown = (visible: boolean) => ({
    // The phone dock has no pill under its toolbar, so a hidden message field rises over the toolbar.
    style: visible ? undefined : phoneDock ? dockStyles.hiddenLiveField : dockStyles.hiddenField,
    pointerEvents: visible ? ('auto' as const) : ('none' as const),
    'aria-hidden': !visible,
    accessibilityElementsHidden: !visible,
    importantForAccessibility: visible ? ('auto' as const) : ('no-hide-descendants' as const)
  })
  return (
    <Animated.View
      // The open keys sit in the dock but take no room from the terminal above it, so opening them
      // never resizes the terminal; they cover its bottom rows, which lift into view like the keyboard.
      style={[
        dockStyles.dock,
        { paddingBottom: insets.bottom, marginTop: -overlap },
        phoneDock && { paddingLeft: insets.left, paddingRight: insets.right },
        liftStyle
      ]}
    >
      {(!phoneDock || expansion.sheetScope !== null) && (
        <MobileTerminalMoreKeysSheet
          key={phoneDock ? expansion.sheetScope : 'row-or-rail'}
          controller={controller}
          visible={phoneDock ? expansion.sheetVisible : rail.moreKeysVisible}
          besideRail={rail.keysInRail}
          phoneBar={phoneBar}
          onClose={phoneDock ? expansion.collapse : rail.closeMoreKeys}
        />
      )}
      {rail.keysInRail ? null : (
        <MobileSessionAccessoryKeys
          controller={controller}
          variant={phoneBar ? 'phoneBar' : 'row'}
          onMoreKeys={phoneBar ? expansion.toggle : rail.openMoreKeys}
          dockHeight={expansion.height}
          onCollapseDock={expansion.collapse}
          toolbar={
            phoneDock
              ? {
                  // Message mode's composer below carries the mode key, mic and keyboard instead.
                  trailing: (
                    <View ref={keepsToolbarKeyboard} style={dockStyles.toolbarTrailing}>
                      {terminalMessageMode ? null : (
                        <>
                          <TerminalInputModeButton controller={controller} iconOnly />
                          {mic(inputStyles.ghostButton)}
                          <MobileTerminalKeyboardToggle
                            canSend={canSend}
                            keyboardUp={keyboardLift > 0}
                            buttonStyle={inputStyles.ghostButton}
                            disabledButtonStyle={inputStyles.disabled}
                            onShowKeyboard={controller.focusLiveInput}
                            onDismissKeyboard={controller.dismissSoftwareKeyboard}
                          />
                        </>
                      )}
                    </View>
                  ),
                  status: liveStatus,
                  statusShown: !terminalMessageMode && (dictating || isAttaching),
                  width: windowSize.width - insets.left - insets.right,
                  maxPadBottom: terminalHeight
                }
              : undefined
          }
        />
      )}
      {phoneDock ? (
        // The field still takes every keystroke and IME composition; the toolbar replaces its face.
        <View style={dockStyles.hiddenLiveField} pointerEvents="none">
          {liveField}
        </View>
      ) : null}
      <View ref={keepsKeyboard}>
        {phoneDock ? null : (
          <View {...shown(!terminalMessageMode)}>
            <View style={dockStyles.inputBar}>
              {terminalMessageMode ? null : leading}
              {liveField}
              {terminalMessageMode ? null : mic(inputStyles.controlButton)}
            </View>
          </View>
        )}
        <View {...shown(terminalMessageMode)}>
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
    </Animated.View>
  )
}

// Message mode: a line written here goes to the terminal with Enter when Send is tapped.
function TerminalMessageField({
  controller,
  actions,
  leading,
  status
}: {
  controller: MobileSessionController
  actions: ReactNode
  leading: ReactNode
  status: ReactNode
}) {
  const dockStyles = useThemedStyles(terminalDockStylesSheet)
  const t = useMobileTranslation()
  const {
    activeHandle,
    activeSessionTab,
    canCompose,
    canSend,
    terminalMessageMode,
    terminalDraft,
    setTerminalDraft,
    messageInputRef,
    handleSendTerminalMessage,
    handleAccessoryKey,
    dockKeys
  } = controller
  const draft = terminalDraft ?? ''
  const terminalTab = activeSessionTab?.type === 'terminal' ? activeSessionTab : null
  const runsAgent = terminalTab !== null && isMobileTerminalTabRunningAgent(terminalTab)
  const agentId =
    terminalTab && runsAgent ? resolveMobileTerminalTabOwnedAgentId(terminalTab) : null
  const agentName = agentId ? tuiAgentDisplayName(agentId) : null
  const showStop =
    runsAgent && terminalTab?.agentStatus?.state === 'working' && draft.trim().length === 0
  return (
    <MessageBox
      inputRef={messageInputRef}
      monospace={!runsAgent}
      style={dockStyles.composer}
      value={draft}
      onChangeText={(text) => {
        if (!activeHandle) {
          return
        }
        if (!dockKeys.interceptTypedCharacter(draft, text, messageInputRef)) {
          setTerminalDraft(activeHandle, text)
        }
      }}
      placeholder={
        runsAgent
          ? t('session.commandDock.messageAgentPlaceholder', 'Message {{agent}}', {
              agent: agentName ?? t('session.commandDock.theAgent', 'the agent')
            })
          : t('session.commandDock.writeCommandPlaceholder', 'Write a command, then send')
      }
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      smartInsertDelete={false}
      // Why: not autofill content, but keyboard must stay default so non-Latin IMEs remain selectable.
      autoComplete="off"
      keyboardType="default"
      // Composing is local, so an outage must not lock the field or drop typed text.
      editable={canCompose}
      tabIndex={terminalMessageMode ? 0 : -1}
      leading={leading}
      middle={<View style={dockStyles.composerStatus}>{status}</View>}
      trailing={
        <>
          {actions}
          {showStop ? (
            <MobileNativeChatStopButton
              held={false}
              onStop={() => void handleAccessoryKey({ bytes: ESC })}
            />
          ) : null}
        </>
      }
      onSend={showStop ? undefined : () => void handleSendTerminalMessage()}
      canSend={canSend && draft.trim().length > 0}
      sendAccessibilityLabel={t('session.commandDock.sendCommand', 'Send command')}
    />
  )
}

// Only this field reads the typed text, so a keystroke re-renders it and not the dock or session.
function LiveInputField({
  controller,
  hidden,
  onFocus,
  trailing
}: {
  controller: MobileSessionController
  hidden: boolean
  onFocus: () => void
  trailing: ReactNode
}) {
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  const t = useMobileTranslation()
  const {
    liveInputCapture,
    handleLiveInputChange,
    handleLiveInputKeyPress,
    bindLiveInputField,
    liveInputRef,
    submitLiveInput,
    canSend,
    dockKeys
  } = controller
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
