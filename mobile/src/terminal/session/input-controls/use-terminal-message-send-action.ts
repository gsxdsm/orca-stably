import { useCallback, useRef } from 'react'
import { triggerError } from '../../../platform/haptics/haptics'
import { currentSoftKeyboardHeight } from '../../../platform/keyboard/keyboard-occlusion'
import { terminalInputSend } from '../../host-operations/mobile-terminal-operations'
import {
  buildTerminalSendParams,
  TERMINAL_INPUT_SEND_OPTIONS
} from '../../input-delivery/terminal-send-request'
import { clearTerminalLiveInputFocusTimer } from '../../live-input/terminal-live-input'
import { normalizeTerminalTextInput } from '../../live-input/terminal-text-input-normalization'
import type { MobileSessionTerminalSendActionsScope } from './use-mobile-session-terminal-send-actions'
import type { useAgentSendKeyboardDismissal } from './use-agent-send-keyboard-dismissal'

export function useTerminalMessageSendAction(
  scope: MobileSessionTerminalSendActionsScope,
  dismissKeyboardAfterAgentSend: ReturnType<typeof useAgentSendKeyboardDismissal>
) {
  const { client } = scope.connection
  const { sendTerminalOrderedInput } = scope.terminalWebview
  const { terminalRefs } = scope.streams
  const { activeHandle } = scope.tabState
  const { activeSessionTab } = scope.selection
  const { deviceTokenRef } = scope.connectionRefs
  const { liveInputRef, liveInputFocusTimerRef, canSend } = scope.liveInput
  const { getSendCompletionGeneration } = scope.nativeChat
  const { messageInputRef, terminalDraft, setTerminalDraft, toggleTerminalMessageMode } =
    scope.terminalMessageMode
  const sendingMessageRef = useRef(false)

  // Message mode: the composed line plus Enter; a refused send keeps the text to retry.
  async function handleSendTerminalMessage() {
    const draft = terminalDraft ?? ''
    if (!client || !activeHandle || !canSend || sendingMessageRef.current || !draft.trim()) {
      return
    }
    sendingMessageRef.current = true
    const sendOrigin = { tab: activeSessionTab, generation: getSendCompletionGeneration() }
    try {
      const response = await sendTerminalOrderedInput(
        client,
        buildTerminalSendParams({
          terminal: activeHandle,
          text: normalizeTerminalTextInput(draft),
          enter: true,
          deviceToken: deviceTokenRef.current
        }),
        TERMINAL_INPUT_SEND_OPTIONS
      )
      const accepted = terminalInputSend.interpret(response) === true
      if (accepted) {
        terminalRefs.current.get(activeHandle)?.scrollToBottom()
        setTerminalDraft(activeHandle, (current) => (current === draft ? '' : current))
      } else {
        triggerError()
      }
      dismissKeyboardAfterAgentSend(sendOrigin, accepted)
    } catch {
      triggerError()
    } finally {
      sendingMessageRef.current = false
    }
  }

  const toggleInputMode = useCallback(() => {
    if (!activeHandle) {
      return
    }
    const keepKeyboard =
      currentSoftKeyboardHeight() > 0 ||
      liveInputRef.current?.isFocused() === true ||
      messageInputRef.current?.isFocused() === true
    clearTerminalLiveInputFocusTimer(liveInputFocusTimerRef)
    const message = toggleTerminalMessageMode(activeHandle)
    if (keepKeyboard) {
      return (message ? messageInputRef : liveInputRef).current?.focus()
    }
  }, [
    activeHandle,
    liveInputFocusTimerRef,
    liveInputRef,
    messageInputRef,
    toggleTerminalMessageMode
  ])

  return { handleSendTerminalMessage, toggleInputMode }
}
