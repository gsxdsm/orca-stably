import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { matchesBeadSearch } from '../../shared/beads/beads-display'
import type {
  BeadDetail,
  BeadStatusSummary,
  BeadSummary,
  BeadsInitOptions,
  BeadsListFilter,
  BeadsListResult,
  BeadsReadyFilter,
  BeadsRepoEntry,
  BeadsRepoStatus
} from '../../shared/beads/beads-types'
import { getBdVersion, resolveBdBinary } from './bd-binary'
import { BeadsError, runBdCommand, runBdJson } from './bd-runner'
import {
  normalizeBeadDetail,
  normalizeBeadHistoryEntry,
  normalizeBeadStatusSummary,
  normalizeBeadSummary
} from './beads-json-normalizer'

const DEFAULT_LIST_LIMIT = 200
const INIT_TIMEOUT_MS = 60_000

type RepoCandidate = {
  id: string
  displayName: string
  path: string
  kind?: string
}

type RawWhereResult = {
  database_path?: string
  path?: string
  prefix?: string
}

export function assertSafeBeadIdentifier(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed) {
    throw new BeadsError('invalid_argument', `${label} is required.`)
  }
  if (trimmed.startsWith('-')) {
    throw new BeadsError('invalid_argument', `${label} must not start with "-".`)
  }
  if (/[\s\0]/.test(trimmed)) {
    throw new BeadsError('invalid_argument', `${label} must not contain whitespace.`)
  }
  return trimmed
}

function assertSafePrefix(value: string): string {
  const trimmed = value.trim()
  if (!trimmed || trimmed.startsWith('-') || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(trimmed)) {
    throw new BeadsError(
      'invalid_argument',
      'Prefix must start with an alphanumeric character and contain only letters, numbers, "-" or "_".'
    )
  }
  return trimmed
}

export function unwrapSingleBeadResult(raw: unknown): unknown {
  return Array.isArray(raw) ? (raw[0] ?? null) : raw
}

async function hasBeadsDirectory(repoPath: string): Promise<boolean> {
  try {
    await access(join(repoPath, '.beads'))
    return true
  } catch {
    return false
  }
}

export async function listRepos(repos: readonly RepoCandidate[]): Promise<BeadsRepoEntry[]> {
  return Promise.all(
    repos.map(async (repo) => ({
      repoId: repo.id,
      name: repo.displayName,
      path: repo.path,
      isFolder: repo.kind === 'folder',
      hasBeads: await hasBeadsDirectory(repo.path)
    }))
  )
}

export async function getStatus(repoPath: string): Promise<BeadsRepoStatus> {
  const binary = await resolveBdBinary()
  if (!binary) {
    return {
      available: false,
      version: null,
      initialized: false,
      prefix: null,
      databasePath: null,
      repoPath,
      summary: null,
      error: 'Beads CLI (`bd`) is not installed or not on PATH.'
    }
  }

  const version = await getBdVersion()

  let whereResult: RawWhereResult | null = null
  try {
    whereResult = await runBdJson<RawWhereResult>(repoPath, ['where', '--json'])
  } catch (err) {
    if (err instanceof BeadsError && err.code === 'beads_not_initialized') {
      return {
        available: true,
        version,
        initialized: false,
        prefix: null,
        databasePath: null,
        repoPath,
        summary: null
      }
    }
    return {
      available: true,
      version,
      initialized: false,
      prefix: null,
      databasePath: null,
      repoPath,
      summary: null,
      error: err instanceof Error ? err.message : String(err)
    }
  }

  let summary: BeadStatusSummary | null = null
  try {
    const rawStatus = await runBdJson<unknown>(repoPath, ['status', '--json'])
    summary = normalizeBeadStatusSummary(rawStatus)
  } catch {
    summary = null
  }

  return {
    available: true,
    version,
    initialized: true,
    prefix: whereResult?.prefix ?? null,
    databasePath: whereResult?.database_path ?? null,
    repoPath,
    summary
  }
}

export async function initStealth(
  repoPath: string,
  options?: BeadsInitOptions
): Promise<BeadsRepoStatus> {
  const stealth = options?.stealth ?? true
  const args = ['init', '--role=maintainer', '--skip-agents', '--skip-hooks', '--quiet']
  if (stealth) {
    args.push('--stealth')
  }
  if (options?.prefix) {
    args.push(`--prefix=${assertSafePrefix(options.prefix)}`)
  }

  await runBdCommand(repoPath, args, { timeoutMs: INIT_TIMEOUT_MS })
  return getStatus(repoPath)
}

export async function listBeads(
  repoPath: string,
  filter?: BeadsListFilter
): Promise<BeadsListResult> {
  const status = await getStatus(repoPath)
  if (!status.available || !status.initialized) {
    return { items: [], status }
  }

  const args = ['list', '--json']
  const hasSearch = Boolean(filter?.search?.trim())

  if (filter?.status === 'all') {
    args.push('--all')
  } else if (filter?.status === 'closed') {
    args.push('--all', '--status=closed')
  } else if (filter?.status) {
    args.push(`--status=${filter.status}`)
  }

  if (filter?.type) {
    args.push(`--type=${filter.type}`)
  }
  if (filter?.priority !== undefined) {
    args.push(`--priority=${filter.priority}`)
  }
  if (filter?.assignee) {
    args.push(`--assignee=${filter.assignee}`)
  }
  if (filter?.label) {
    args.push(`--label=${filter.label}`)
  }
  if (filter?.parent) {
    args.push(`--parent=${assertSafeBeadIdentifier(filter.parent, 'Parent ID')}`)
  }

  const requestedLimit = filter?.limit ?? DEFAULT_LIST_LIMIT
  args.push(hasSearch ? '--limit=0' : `--limit=${requestedLimit}`)

  const raw = await runBdJson<unknown>(repoPath, args)
  let items: BeadSummary[] = Array.isArray(raw) ? raw.map(normalizeBeadSummary) : []

  if (hasSearch && filter?.search) {
    items = items.filter((item) => matchesBeadSearch(item, filter.search!))
    if (requestedLimit > 0 && items.length > requestedLimit) {
      items = items.slice(0, requestedLimit)
    }
  }

  return { items, status }
}

export async function listReady(
  repoPath: string,
  filter?: BeadsReadyFilter
): Promise<BeadsListResult> {
  const status = await getStatus(repoPath)
  if (!status.available || !status.initialized) {
    return { items: [], status }
  }

  const args = ['ready', '--json']
  if (filter?.type) {
    args.push(`--type=${filter.type}`)
  }
  if (filter?.priority !== undefined) {
    args.push(`--priority=${filter.priority}`)
  }
  if (filter?.assignee) {
    args.push(`--assignee=${filter.assignee}`)
  }
  if (filter?.label) {
    args.push(`--label=${filter.label}`)
  }
  args.push(`--limit=${filter?.limit ?? DEFAULT_LIST_LIMIT}`)

  const raw = await runBdJson<unknown>(repoPath, args)
  const items: BeadSummary[] = Array.isArray(raw) ? raw.map(normalizeBeadSummary) : []
  return { items, status }
}

export async function showBead(
  repoPath: string,
  id: string,
  includeHistory = false
): Promise<BeadDetail> {
  const safeId = assertSafeBeadIdentifier(id, 'Bead ID')
  const raw = await runBdJson<unknown>(repoPath, [
    'show',
    safeId,
    '--include-comments',
    '--include-dependents',
    '--json'
  ])
  const item = unwrapSingleBeadResult(raw)
  if (!item) {
    throw new BeadsError('bd_command_failed', `Bead not found: ${safeId}`)
  }

  const detail = normalizeBeadDetail(item)
  if (includeHistory) {
    try {
      const rawHistory = await runBdJson<unknown>(repoPath, ['history', safeId, '--json'])
      detail.history = Array.isArray(rawHistory)
        ? rawHistory
            .map(normalizeBeadHistoryEntry)
            .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
        : []
    } catch {
      detail.history = []
    }
  }
  return detail
}
