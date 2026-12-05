import {
  BEAD_DEPENDENCY_TYPES,
  BEAD_PRIORITIES,
  BEAD_STATUSES,
  BEAD_TYPES,
  type BeadDependencyType,
  type BeadPriority,
  type BeadStatus,
  type BeadSummary,
  type BeadTab,
  type BeadType
} from './beads-types'

export type BeadPriorityMeta = {
  value: BeadPriority
  code: `P${BeadPriority}`
  label: string
  fullLabel: string
}

export const BEAD_PRIORITY_META: Record<BeadPriority, BeadPriorityMeta> = {
  0: { value: 0, code: 'P0', label: 'Critical', fullLabel: 'P0 Critical' },
  1: { value: 1, code: 'P1', label: 'High', fullLabel: 'P1 High' },
  2: { value: 2, code: 'P2', label: 'Medium', fullLabel: 'P2 Medium' },
  3: { value: 3, code: 'P3', label: 'Low', fullLabel: 'P3 Low' },
  4: { value: 4, code: 'P4', label: 'Backlog', fullLabel: 'P4 Backlog' }
}

export const BEAD_STATUS_LABELS: Record<BeadStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  deferred: 'Deferred',
  closed: 'Closed'
}

export const BEAD_TYPE_LABELS: Record<BeadType, string> = {
  task: 'Task',
  bug: 'Bug',
  feature: 'Feature',
  epic: 'Epic',
  chore: 'Chore'
}

export const BEAD_TAB_LABELS: Record<BeadTab, string> = {
  ready: 'Ready',
  open: 'Open',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  deferred: 'Deferred',
  closed: 'Closed',
  all: 'All'
}

export function isBeadStatus(value: string): value is BeadStatus {
  return BEAD_STATUSES.some((status) => status === value)
}

export function isBeadType(value: string): value is BeadType {
  return BEAD_TYPES.some((type) => type === value)
}

export function isBeadDependencyType(value: string): value is BeadDependencyType {
  return BEAD_DEPENDENCY_TYPES.some((type) => type === value)
}

export function toBeadPriority(value: unknown): BeadPriority | null {
  if (typeof value === 'number' && Number.isInteger(value)) {
    return BEAD_PRIORITIES.find((priority) => priority === value) ?? null
  }
  if (typeof value === 'string') {
    const trimmed = value.trim().toUpperCase()
    const num = Number(trimmed.startsWith('P') ? trimmed.slice(1) : trimmed)
    if (Number.isInteger(num)) {
      return BEAD_PRIORITIES.find((priority) => priority === num) ?? null
    }
  }
  return null
}

export function normalizeBeadPriority(value: unknown): BeadPriority {
  return toBeadPriority(value) ?? 2
}

export function formatBeadPriorityCode(priority: BeadPriority): string {
  return BEAD_PRIORITY_META[priority]?.code ?? `P${priority}`
}

export function formatBeadPriorityLabel(priority: BeadPriority): string {
  return BEAD_PRIORITY_META[priority]?.fullLabel ?? `P${priority}`
}

export function formatBeadStatusLabel(status: string): string {
  if (isBeadStatus(status)) {
    return BEAD_STATUS_LABELS[status]
  }
  return status.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

export function formatBeadTypeLabel(issueType: string): string {
  if (isBeadType(issueType)) {
    return BEAD_TYPE_LABELS[issueType]
  }
  return issueType.replace(/[_-]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

export function formatBeadRelativeTime(
  isoDate: string | null | undefined,
  nowMs = Date.now()
): string {
  if (!isoDate) {
    return ''
  }
  const timestamp = Date.parse(isoDate)
  if (!Number.isFinite(timestamp)) {
    return ''
  }
  const diffSeconds = Math.max(0, Math.floor((nowMs - timestamp) / 1000))
  if (diffSeconds < 60) {
    return 'just now'
  }
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`
  }
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) {
    return `${diffHours}h ago`
  }
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) {
    return `${diffDays}d ago`
  }
  const diffMonths = Math.floor(diffDays / 30)
  if (diffMonths < 12) {
    return `${diffMonths}mo ago`
  }
  return `${Math.floor(diffMonths / 12)}y ago`
}

export type BeadSortField = 'priority' | 'updated' | 'created' | 'title'

export function sortBeads(
  items: readonly BeadSummary[],
  sortBy: BeadSortField = 'priority'
): BeadSummary[] {
  return [...items].sort((a, b) => {
    if (sortBy === 'priority') {
      if (a.priority !== b.priority) {
        return a.priority - b.priority
      }
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    }
    if (sortBy === 'updated') {
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    }
    if (sortBy === 'created') {
      return Date.parse(b.createdAt) - Date.parse(a.createdAt)
    }
    return a.title.localeCompare(b.title)
  })
}

export function matchesBeadSearch(item: BeadSummary, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return true
  }
  return (
    item.id.toLowerCase().includes(needle) ||
    item.title.toLowerCase().includes(needle) ||
    item.description.toLowerCase().includes(needle) ||
    (item.assignee?.toLowerCase().includes(needle) ?? false) ||
    item.labels.some((label) => label.toLowerCase().includes(needle))
  )
}
