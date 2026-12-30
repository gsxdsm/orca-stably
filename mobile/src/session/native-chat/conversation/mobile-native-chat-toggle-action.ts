import { MessageSquare, SquareTerminal } from 'lucide-react-native'
import type { ActionSheetAction } from '../../../components/sheets/ActionSheetModal'
import type { Translate } from '../../../i18n/mobile-i18n'
import { formatAgentTypeLabel } from '../../../../../src/shared/agent-status/presentation/agent-type-label'
import { isNativeChatSupportedAgent } from '../../../../../src/shared/native-chat/native-chat-agent-support'
import { currentMobileTerminalAgentStatus } from '../../tabs/mobile-terminal-tab-agent'
import { resolveMobileNativeChat, type MobileNativeChatTab } from './mobile-native-chat-eligibility'

type ToggleTab = MobileNativeChatTab & {
  id: string
  terminal: string | null
}

function togglePresentation(isChat: boolean, t: Translate) {
  return {
    label: isChat
      ? t('session.nativeChatToggleAction.switchToTerminalView', 'Switch to terminal')
      : t('session.nativeChatToggleAction.switchToChatView', 'Switch to chat'),
    icon: isChat ? SquareTerminal : MessageSquare
  }
}

export function mobileAgentViewSwitch(args: {
  tab: ToggleTab
  terminalHandle: string | null
  isChat: boolean
  nativeChatTranscriptIsLocalReadable: boolean
  t: Translate
}) {
  const { tab, terminalHandle, isChat } = args
  if (!terminalHandle || tab.terminal !== terminalHandle) {
    return null
  }
  const chat = resolveMobileNativeChat(tab, args.nativeChatTranscriptIsLocalReadable)
  if (!chat || !['claude', 'opencode', 'opencode2'].includes(chat.agent)) {
    return null
  }
  // A remembered session may outlive the program in this pane. Always let a reader go back.
  if (
    !isChat &&
    (!chat.sessionLive ||
      !chat.sessionId ||
      !chat.agentConfirmed ||
      !currentMobileTerminalAgentStatus(tab))
  ) {
    return null
  }
  return { ...togglePresentation(isChat, args.t), chat }
}

export function getMobileNativeChatToggleActions(args: {
  terminalHandle: string | null
  tabs: readonly ToggleTab[]
  isTabChatView: (tabId: string) => boolean
  nativeChatTranscriptIsLocalReadable: boolean
  hermesOverlaySupported?: boolean
  structuredAgents?: readonly string[]
  /** terminal.list identity. Used only when the tab itself does not name an agent, and only for Hermes. */
  hostAgentIdentity?: string | null
  onToggle: (tabId: string) => void
  t: Translate
}): ActionSheetAction[] {
  const { terminalHandle, tabs, isTabChatView, onToggle } = args
  const tab = terminalHandle
    ? tabs.find((candidate) => candidate.terminal === terminalHandle)
    : null
  if (!tab) {
    return []
  }
  if (
    !resolveMobileNativeChat(
      tab,
      args.nativeChatTranscriptIsLocalReadable,
      args.hermesOverlaySupported
    )
  ) {
    if (
      (terminalLaunchAgent(tab) ?? args.hostAgentIdentity) === 'hermes' &&
      !args.hermesOverlaySupported
    ) {
      return []
    }
    return structuredChatTerminalExplanation(tab, args.structuredAgents ?? [], args.t)
  }
  const isChat = isTabChatView(tab.id)
  return [
    {
      id: 'toggleChatView',
      ...togglePresentation(isChat, args.t),
      onPress: () => {
        onToggle(tab.id)
      }
    }
  ]
}

function terminalLaunchAgent(tab: MobileNativeChatTab): string | null {
  return tab.launchAgent ?? tab.agentStatus?.agentType ?? tab.agent ?? null
}

// A structured chat is a new session. The running terminal has no transcript this view can adopt.
function structuredChatTerminalExplanation(
  tab: MobileNativeChatTab,
  structuredAgents: readonly string[],
  t: Translate
): ActionSheetAction[] {
  const agent = terminalLaunchAgent(tab)
  if (!agent || isNativeChatSupportedAgent(agent) || !structuredAgents.includes(agent)) {
    return []
  }
  return [
    {
      id: 'structuredChatUnavailable',
      label: t(
        'session.nativeChatToggleAction.terminalCannotSwitchToChat',
        "Can't switch this {{agent}} terminal to Chat",
        { agent: formatAgentTypeLabel(agent) }
      ),
      hint: t(
        'session.nativeChatToggleAction.startNewChatSession',
        'Start a new session with Chat UI on'
      ),
      icon: MessageSquare,
      disabled: true,
      onPress: () => {}
    }
  ]
}
