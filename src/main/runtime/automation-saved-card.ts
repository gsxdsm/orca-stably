import type {
  AgentJournalAutomationSavedHost,
  AgentJournalAutomationSavedItem
} from '../../shared/agent-journal-orca-card-items'
import type { Automation } from '../../shared/automations/automation-definition'
import { botAutomationFacts } from '../../shared/bots/automations/bot-automation-rows'
import { appendOrcaChatCard } from './orca-chat-card'

/** Show what a chat's agent saved in that chat only. Never fails the save. */
export function recordAutomationSavedCard(
  callerSessionId: string | undefined,
  change: 'created' | 'updated',
  automation: Automation,
  host?: AgentJournalAutomationSavedHost
): void {
  recordAutomationSavedCardItem(callerSessionId, {
    kind: 'automation-saved',
    change,
    automation: botAutomationFacts(automation),
    ...(automation.bot ? { resultsTo: automation.bot.resultsTo } : {}),
    ...(automation.bot?.runsIn === 'new' && automation.bot.agentSetup
      ? { agentSetup: automation.bot.agentSetup }
      : {}),
    ...(host ? { host } : {})
  })
}

/** Appends a pre-built automation-saved card (e.g. saved on a paired remote host) to its local chat. */
export function recordAutomationSavedCardItem(
  callerSessionId: string | undefined,
  body: AgentJournalAutomationSavedItem
): void {
  if (callerSessionId) {
    void appendOrcaChatCard(callerSessionId, body, 'showing a saved automation in its chat')
  }
}

/** Appends a validated remote `automation.recordSavedCard` payload to its local caller chat. */
export function recordRemoteAutomationSavedCardParams(
  callerSessionId: string | undefined,
  params: {
    change: 'created' | 'updated'
    automation: unknown
    resultsTo?: AgentJournalAutomationSavedItem['resultsTo']
    agentSetup?: unknown
    host: AgentJournalAutomationSavedHost
  }
): boolean {
  if (!callerSessionId) {
    return false
  }
  recordAutomationSavedCardItem(callerSessionId, {
    kind: 'automation-saved',
    change: params.change,
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: validated by AutomationRecordSavedCard.
    automation: params.automation as AgentJournalAutomationSavedItem['automation'],
    ...(params.resultsTo !== undefined ? { resultsTo: params.resultsTo } : {}),
    ...(params.agentSetup !== undefined
      ? {
          // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: validated by AutomationRecordSavedCard.
          agentSetup: params.agentSetup as AgentJournalAutomationSavedItem['agentSetup']
        }
      : {}),
    host: params.host
  })
  return true
}
