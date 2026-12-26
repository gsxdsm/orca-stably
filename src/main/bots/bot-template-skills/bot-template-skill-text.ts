// Our own SKILL.md for each template skill, written into a template bot's home.
import type { BotTemplateSkill } from '../../../shared/bots/create/bot-templates'
import { SKILL as bugReproduction } from './bug-reproduction'
import { SKILL as ciFailureTriage } from './ci-failure-triage'
import { SKILL as dependencyUpgrade } from './dependency-upgrade'
import { SKILL as feedbackThemes } from './feedback-themes'
import { SKILL as incidentTimeline } from './incident-timeline'
import { SKILL as issueTriage } from './issue-triage'
import { SKILL as localDevLoop } from './local-dev-loop'
import { SKILL as prReviewChecklist } from './pr-review-checklist'
import { SKILL as proactivePartner } from './proactive-partner'
import { SKILL as releaseNotesStyle } from './release-notes-style'
import { SKILL as releaseReadiness } from './release-readiness'
import { SKILL as securityChecklist } from './security-checklist'
import { SKILL as specFormat } from './spec-format'
import { SKILL as statusBrief } from './status-brief'
import { SKILL as workspaceHygiene } from './workspace-hygiene'

export const BOT_TEMPLATE_SKILL_TEXT: Record<BotTemplateSkill, string> = {
  'bug-reproduction': bugReproduction,
  'ci-failure-triage': ciFailureTriage,
  'dependency-upgrade': dependencyUpgrade,
  'feedback-themes': feedbackThemes,
  'incident-timeline': incidentTimeline,
  'issue-triage': issueTriage,
  'local-dev-loop': localDevLoop,
  'pr-review-checklist': prReviewChecklist,
  'proactive-partner': proactivePartner,
  'release-notes-style': releaseNotesStyle,
  'release-readiness': releaseReadiness,
  'security-checklist': securityChecklist,
  'spec-format': specFormat,
  'status-brief': statusBrief,
  'workspace-hygiene': workspaceHygiene
}
