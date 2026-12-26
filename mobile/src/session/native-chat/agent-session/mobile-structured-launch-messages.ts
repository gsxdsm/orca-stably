import { translate } from '../../../i18n/mobile-i18n'
import { sayMobileAgentSessionFailure } from './agent-session-failure-copy'
import {
  readAgentSessionWslOffline,
  wslOfflineSentence
} from '../../../../../src/shared/agent-session/failures/agent-session-wsl-offline'
import type { AgentSessionRefusalReference } from '../../../../../src/shared/agent-session/failures/agent-session-wire-refusals'
import type { StructuredAgentId } from '../../../../../src/shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import { TUI_AGENT_DISPLAY_NAMES } from '../../../../../src/shared/agent-launch/catalog/tui-agent-display-names'

function agentLabel(agent: StructuredAgentId): string {
  const names: Record<string, string> = TUI_AGENT_DISPLAY_NAMES
  return names[agent] ?? agent
}

export const unconfirmedMessage = (agent: StructuredAgentId): string =>
  translate(
    'chat.agentSession.launchUnconfirmed',
    'The {{agent}} chat result could not be confirmed.',
    { agent: agentLabel(agent) }
  )

export const failedMessage = (agent: StructuredAgentId): string =>
  translate('chat.agentSession.launchFailed', 'Could not open {{agent}} chat.', {
    agent: agentLabel(agent)
  })

/** Why a chat in an offline WSL project was refused; null for any other refusal. */
export function offlineRefusalMessage(
  refusal: AgentSessionRefusalReference | undefined
): string | null {
  const details = refusal?.details
  return details && 'wslOffline' in details
    ? wslOfflineSentence(
        readAgentSessionWslOffline(details.wslOffline),
        sayMobileAgentSessionFailure
      )
    : null
}
