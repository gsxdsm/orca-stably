import type { BeadPriority, BeadStatusSummary, BeadTab } from '../../../../shared/beads/beads-types'

export type BeadsHostOption = {
  key: string
  label: string
  environmentId: string | null
}

export function getBeadTabCount(
  summary: BeadStatusSummary | null | undefined,
  tab: BeadTab
): number | null {
  if (!summary) {
    return null
  }
  switch (tab) {
    case 'ready':
      return summary.ready
    case 'open':
      return summary.open
    case 'in_progress':
      return summary.inProgress
    case 'blocked':
      return summary.blocked
    case 'deferred':
      return summary.deferred
    case 'closed':
      return summary.closed
    case 'all':
      return summary.total
  }
}

export function getBeadPriorityBadgeClass(priority: BeadPriority): string {
  switch (priority) {
    case 0:
      return 'border-destructive/40 bg-destructive/10 text-destructive'
    case 1:
      return 'border-status-warning-border bg-status-warning-background text-status-warning-text'
    case 2:
      return 'border-border bg-secondary text-secondary-foreground'
    case 3:
      return 'border-border bg-transparent text-muted-foreground'
    case 4:
      return 'border-border/70 bg-transparent text-muted-foreground/80'
  }
}

export function getBeadStatusDotClass(status: string): string {
  switch (status) {
    case 'in_progress':
      return 'bg-foreground'
    case 'blocked':
      return 'bg-destructive'
    case 'deferred':
      return 'bg-muted-foreground/45'
    case 'closed':
      return 'bg-muted-foreground/30'
    default:
      return 'border border-foreground/60 bg-transparent'
  }
}

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac')
}

export function isPrimarySubmitModifier(event: { metaKey: boolean; ctrlKey: boolean }): boolean {
  return isMacPlatform() ? event.metaKey : event.ctrlKey
}

export function parseCsvTokens(raw: string): string[] {
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}

export async function runWithFinally(
  work: () => Promise<void>,
  onFinally: () => void
): Promise<void> {
  try {
    await work()
  } finally {
    onFinally()
  }
}
