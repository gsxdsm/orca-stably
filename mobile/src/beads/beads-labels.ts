import { formatBeadStatusLabel, formatBeadTypeLabel } from '../../../src/shared/beads/beads-display'
import type { BeadPriority, BeadTab } from '../../../src/shared/beads/beads-types'
import type { Translate } from '../i18n/mobile-i18n'

export function beadTabLabel(t: Translate, tab: BeadTab): string {
  switch (tab) {
    case 'ready':
      return t('beads.tabs.ready', 'Ready')
    case 'open':
      return t('beads.tabs.open', 'Open')
    case 'in_progress':
      return t('beads.tabs.inProgress', 'In Progress')
    case 'blocked':
      return t('beads.tabs.blocked', 'Blocked')
    case 'deferred':
      return t('beads.tabs.deferred', 'Deferred')
    case 'closed':
      return t('beads.tabs.closed', 'Closed')
    case 'all':
      return t('beads.tabs.all', 'All')
  }
}

export function beadStatusLabel(t: Translate, status: string): string {
  switch (status) {
    case 'open':
      return t('beads.status.open', 'Open')
    case 'in_progress':
      return t('beads.status.inProgress', 'In Progress')
    case 'blocked':
      return t('beads.status.blocked', 'Blocked')
    case 'deferred':
      return t('beads.status.deferred', 'Deferred')
    case 'closed':
      return t('beads.status.closed', 'Closed')
    default:
      return formatBeadStatusLabel(status)
  }
}

export function beadTypeLabel(t: Translate, issueType: string): string {
  switch (issueType) {
    case 'task':
      return t('beads.types.task', 'Task')
    case 'bug':
      return t('beads.types.bug', 'Bug')
    case 'feature':
      return t('beads.types.feature', 'Feature')
    case 'epic':
      return t('beads.types.epic', 'Epic')
    case 'chore':
      return t('beads.types.chore', 'Chore')
    default:
      return formatBeadTypeLabel(issueType)
  }
}

export function beadPriorityLabel(t: Translate, priority: BeadPriority): string {
  switch (priority) {
    case 0:
      return t('beads.priority.p0', 'P0 Critical')
    case 1:
      return t('beads.priority.p1', 'P1 High')
    case 2:
      return t('beads.priority.p2', 'P2 Medium')
    case 3:
      return t('beads.priority.p3', 'P3 Low')
    case 4:
      return t('beads.priority.p4', 'P4 Backlog')
  }
}
