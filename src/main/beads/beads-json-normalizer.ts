import { normalizeBeadPriority } from '../../shared/beads/beads-display'
import type {
  BeadComment,
  BeadDependencyRef,
  BeadDetail,
  BeadHistoryEntry,
  BeadStatusSummary,
  BeadSummary
} from '../../shared/beads/beads-types'

type RawRecord = Record<string, unknown>

function asRecord(value: unknown): RawRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: guarded non-null, non-array object above
  return value as RawRecord
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNullableString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function asNonNegativeInt(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0)
}

export function normalizeBeadDependencyRef(raw: unknown): BeadDependencyRef | null {
  const rec = asRecord(raw)
  if (!rec) {
    return null
  }
  const id = asString(rec.id)
  if (!id) {
    return null
  }
  return {
    id,
    title: asString(rec.title),
    status: asString(rec.status, 'open'),
    priority: normalizeBeadPriority(rec.priority),
    issueType: asString(rec.issue_type ?? rec.issueType, 'task'),
    dependencyType: asString(rec.dependency_type ?? rec.dependencyType, 'blocks')
  }
}

export function normalizeBeadComment(raw: unknown): BeadComment | null {
  const rec = asRecord(raw)
  if (!rec) {
    return null
  }
  const id = rec.id !== undefined && rec.id !== null ? String(rec.id) : ''
  if (!id) {
    return null
  }
  return {
    id,
    issueId: asString(rec.issue_id ?? rec.issueId),
    author: asString(rec.author),
    text: asString(rec.text),
    createdAt: asString(rec.created_at ?? rec.createdAt)
  }
}

export function normalizeBeadSummary(raw: unknown): BeadSummary {
  const rec = asRecord(raw) ?? {}
  const dependencies = Array.isArray(rec.dependencies) ? rec.dependencies : []
  const dependents = Array.isArray(rec.dependents) ? rec.dependents : []
  const comments = Array.isArray(rec.comments) ? rec.comments : []

  return {
    id: asString(rec.id),
    title: asString(rec.title),
    description: asString(rec.description),
    status: asString(rec.status, 'open'),
    priority: normalizeBeadPriority(rec.priority),
    issueType: asString(rec.issue_type ?? rec.issueType, 'task'),
    assignee: asNullableString(rec.assignee),
    owner: asNullableString(rec.owner),
    labels: asStringArray(rec.labels),
    parent: asNullableString(rec.parent),
    createdAt: asString(rec.created_at ?? rec.createdAt),
    updatedAt: asString(rec.updated_at ?? rec.updatedAt),
    startedAt: asNullableString(rec.started_at ?? rec.startedAt),
    closedAt: asNullableString(rec.closed_at ?? rec.closedAt),
    closeReason: asNullableString(rec.close_reason ?? rec.closeReason),
    dependencyCount: asNonNegativeInt(
      rec.dependency_count ?? rec.dependencyCount,
      dependencies.length
    ),
    dependentCount: asNonNegativeInt(rec.dependent_count ?? rec.dependentCount, dependents.length),
    commentCount: asNonNegativeInt(rec.comment_count ?? rec.commentCount, comments.length)
  }
}

export function normalizeBeadDetail(raw: unknown): BeadDetail {
  const rec = asRecord(raw) ?? {}
  const summary = normalizeBeadSummary(rec)
  const dependencies = Array.isArray(rec.dependencies)
    ? rec.dependencies
        .map(normalizeBeadDependencyRef)
        .filter((item): item is BeadDependencyRef => item !== null)
    : []
  const dependents = Array.isArray(rec.dependents)
    ? rec.dependents
        .map(normalizeBeadDependencyRef)
        .filter((item): item is BeadDependencyRef => item !== null)
    : []
  const comments = Array.isArray(rec.comments)
    ? rec.comments.map(normalizeBeadComment).filter((item): item is BeadComment => item !== null)
    : []

  return {
    ...summary,
    notes: asString(rec.notes),
    dependencies,
    dependents,
    comments,
    dependencyCount: Math.max(summary.dependencyCount, dependencies.length),
    dependentCount: Math.max(summary.dependentCount, dependents.length),
    commentCount: Math.max(summary.commentCount, comments.length)
  }
}

export function normalizeBeadHistoryEntry(raw: unknown): BeadHistoryEntry | null {
  const rec = asRecord(raw)
  if (!rec) {
    return null
  }
  const issue = asRecord(rec.Issue ?? rec.issue) ?? {}
  const commitHash = asString(rec.CommitHash ?? rec.commitHash)
  if (!commitHash) {
    return null
  }
  return {
    commitHash,
    committer: asString(rec.Committer ?? rec.committer),
    commitDate: asString(rec.CommitDate ?? rec.commitDate),
    title: asString(issue.title),
    status: asString(issue.status, 'open'),
    priority: normalizeBeadPriority(issue.priority),
    issueType: asString(issue.issue_type ?? issue.issueType, 'task'),
    assignee: asNullableString(issue.assignee),
    description: asString(issue.description)
  }
}

export function normalizeBeadStatusSummary(raw: unknown): BeadStatusSummary | null {
  const rec = asRecord(raw)
  if (!rec) {
    return null
  }
  const summary = asRecord(rec.summary) ?? rec
  return {
    total: asNonNegativeInt(summary.total_issues ?? summary.total),
    open: asNonNegativeInt(summary.open_issues ?? summary.open),
    inProgress: asNonNegativeInt(summary.in_progress_issues ?? summary.inProgress),
    blocked: asNonNegativeInt(summary.blocked_issues ?? summary.blocked),
    deferred: asNonNegativeInt(summary.deferred_issues ?? summary.deferred),
    closed: asNonNegativeInt(summary.closed_issues ?? summary.closed),
    ready: asNonNegativeInt(summary.ready_issues ?? summary.ready)
  }
}
