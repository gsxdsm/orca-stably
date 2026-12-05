import { resolve } from 'node:path'
import {
  BEAD_DEPENDENCY_TYPES,
  BEAD_STATUSES,
  type BeadDependencyType,
  type BeadPriority,
  type BeadStatus,
  type BeadsRepoEntry
} from '../../shared/beads/beads-types'
import { getOptionalStringFlag } from '../arguments/flags'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'

export type BeadsRepoTarget = {
  repoId?: string
  repoPath?: string
  repoName?: string
}

function normalizePathForMatch(value: string): string {
  return value.replace(/[\\/]+$/, '')
}

export function matchBeadsRepoSelector(
  selector: string,
  repos: readonly BeadsRepoEntry[],
  cwd?: string
): BeadsRepoEntry | null {
  const trimmed = selector.trim()
  if (!trimmed) {
    return null
  }
  if (trimmed.startsWith('id:')) {
    const id = trimmed.slice(3).trim()
    return repos.find((repo) => repo.repoId === id) ?? null
  }
  if (trimmed.startsWith('name:')) {
    const name = trimmed.slice(5).trim().toLowerCase()
    return repos.find((repo) => repo.name.toLowerCase() === name) ?? null
  }
  if (trimmed.startsWith('path:')) {
    const rawPath = trimmed.slice(5).trim()
    const resolved = normalizePathForMatch(cwd ? resolve(cwd, rawPath) : rawPath)
    return repos.find((repo) => normalizePathForMatch(repo.path) === resolved) ?? null
  }

  const byId = repos.find((repo) => repo.repoId === trimmed)
  if (byId) {
    return byId
  }
  const lower = trimmed.toLowerCase()
  const byName = repos.find((repo) => repo.name.toLowerCase() === lower)
  if (byName) {
    return byName
  }
  const resolved = normalizePathForMatch(cwd ? resolve(cwd, trimmed) : trimmed)
  return repos.find((repo) => normalizePathForMatch(repo.path) === resolved) ?? null
}

export async function resolveBeadsTarget(
  flags: Map<string, string | boolean>,
  cwd: string,
  client: Pick<RuntimeClient, 'call' | 'isRemote'>
): Promise<BeadsRepoTarget> {
  const repoSelector = getOptionalStringFlag(flags, 'repo')?.trim()
  const pathFlag = getOptionalStringFlag(flags, 'path')?.trim()

  if (repoSelector && pathFlag) {
    throw new RuntimeClientError('invalid_argument', 'Use either --repo or --path, not both.')
  }

  if (pathFlag) {
    return { repoPath: client.isRemote ? pathFlag : resolve(cwd, pathFlag) }
  }

  if (repoSelector) {
    const response = await client.call<{ repos: BeadsRepoEntry[] }>('beads.repos')
    const matched = matchBeadsRepoSelector(
      repoSelector,
      response.result.repos ?? [],
      client.isRemote ? undefined : cwd
    )
    if (matched) {
      return {
        repoId: matched.repoId,
        repoPath: matched.path,
        repoName: matched.name
      }
    }
    if (repoSelector.startsWith('id:')) {
      return { repoId: repoSelector.slice(3).trim() }
    }
    if (repoSelector.startsWith('path:')) {
      const rawPath = repoSelector.slice(5).trim()
      return { repoPath: client.isRemote ? rawPath : resolve(cwd, rawPath) }
    }
    throw new RuntimeClientError(
      'invalid_argument',
      `Unknown repository "${repoSelector}". Run \`orca beads repos\` to list repositories.`
    )
  }

  return { repoPath: cwd }
}

export function repoTargetParams(target: BeadsRepoTarget): {
  repoId?: string
  repoPath?: string
} {
  return {
    ...(target.repoId ? { repoId: target.repoId } : {}),
    ...(target.repoPath ? { repoPath: target.repoPath } : {})
  }
}

export function parseBeadPriorityFlag(
  flags: Map<string, string | boolean>,
  name = 'priority'
): BeadPriority | undefined {
  const raw = getOptionalStringFlag(flags, name)?.trim()
  if (raw === undefined) {
    return undefined
  }
  const normalized = raw.toUpperCase().startsWith('P') ? raw.slice(1) : raw
  const parsed = Number(normalized)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 4) {
    throw new RuntimeClientError('invalid_argument', `--${name} must be an integer from 0 to 4.`)
  }
  return parsed as BeadPriority
}

export function parseBeadStatusFlag(
  flags: Map<string, string | boolean>,
  allowAll: true
): BeadStatus | 'all' | undefined
export function parseBeadStatusFlag(
  flags: Map<string, string | boolean>,
  allowAll?: false
): BeadStatus | undefined
export function parseBeadStatusFlag(
  flags: Map<string, string | boolean>,
  allowAll = false
): BeadStatus | 'all' | undefined {
  const raw = getOptionalStringFlag(flags, 'status')?.trim().toLowerCase()
  if (raw === undefined) {
    return undefined
  }
  if (allowAll && raw === 'all') {
    return 'all'
  }
  if ((BEAD_STATUSES as readonly string[]).includes(raw)) {
    return raw as BeadStatus
  }
  const allowed = allowAll ? [...BEAD_STATUSES, 'all'].join(', ') : BEAD_STATUSES.join(', ')
  throw new RuntimeClientError('invalid_argument', `--status must be one of: ${allowed}.`)
}

export function parseBeadDepTypeFlag(
  flags: Map<string, string | boolean>
): BeadDependencyType | undefined {
  const raw = getOptionalStringFlag(flags, 'type')?.trim().toLowerCase()
  if (raw === undefined) {
    return undefined
  }
  if ((BEAD_DEPENDENCY_TYPES as readonly string[]).includes(raw)) {
    return raw as BeadDependencyType
  }
  throw new RuntimeClientError(
    'invalid_argument',
    `--type must be one of: ${BEAD_DEPENDENCY_TYPES.join(', ')}.`
  )
}
