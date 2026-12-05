import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { BeadDetail } from '../../shared/beads/beads-types'
import { parseBotItemBeadRef } from '../../shared/bots/bot-items'
import { getRepoRoutingConnectionId } from '../../shared/execution-host/execution-host'
import { closeBead, showBead } from '../beads/beads-service'
import type { BotItemLinkRecord } from './bot-items-schema'

export type BeadAutoCloseRepo = {
  id: string
  path: string
  connectionId?: string | null
}

export type BeadAutoCloseResult = {
  closed: string[]
  skipped: string[]
  errors: string[]
}

async function isDirectory(dirPath: string): Promise<boolean> {
  try {
    return (await stat(dirPath)).isDirectory()
  } catch {
    return false
  }
}

async function findBeadInRepos(
  beadId: string,
  repoRef: string | undefined,
  repos: readonly BeadAutoCloseRepo[]
): Promise<{ repoPath: string; bead: BeadDetail } | null> {
  if (repoRef) {
    const matchedRepo = repos.find(
      (repo) => !getRepoRoutingConnectionId(repo) && (repo.id === repoRef || repo.path === repoRef)
    )
    const candidatePath = matchedRepo?.path ?? ((await isDirectory(repoRef)) ? repoRef : null)
    if (!candidatePath) {
      return null
    }
    const bead = await showBead(candidatePath, beadId)
    return { repoPath: candidatePath, bead }
  }

  for (const repo of repos) {
    if (getRepoRoutingConnectionId(repo)) {
      continue
    }
    if (!(await isDirectory(join(repo.path, '.beads')))) {
      continue
    }
    try {
      const bead = await showBead(repo.path, beadId)
      return { repoPath: repo.path, bead }
    } catch {
      // Not in this repository; try the next local repo with .beads.
    }
  }
  return null
}

export function buildBotItemBeadCloseReason(itemNumber: number, closeNote?: string | null): string {
  const note = closeNote?.trim()
  return note
    ? `Closed with Orca bot item #${itemNumber}: ${note}`
    : `Closed with Orca bot item #${itemNumber}`
}

/** Best-effort auto-close for any beads linked to a bot item transitioning to `done`. */
export async function autoCloseLinkedBeads(options: {
  links: readonly Pick<BotItemLinkRecord, 'kind' | 'ref'>[]
  itemNumber: number
  closeNote?: string | null
  repos: readonly BeadAutoCloseRepo[]
}): Promise<BeadAutoCloseResult> {
  const beadLinks = options.links.filter((link) => link.kind === 'bead')
  const result: BeadAutoCloseResult = { closed: [], skipped: [], errors: [] }
  if (beadLinks.length === 0) {
    return result
  }

  const reason = buildBotItemBeadCloseReason(options.itemNumber, options.closeNote)
  const seen = new Set<string>()

  for (const link of beadLinks) {
    const parsed = parseBotItemBeadRef(link.ref)
    if (!parsed) {
      result.skipped.push(link.ref)
      continue
    }
    const dedupeKey = `${parsed.repoRef ?? ''}::${parsed.beadId}`
    if (seen.has(dedupeKey)) {
      continue
    }
    seen.add(dedupeKey)

    try {
      const found = await findBeadInRepos(parsed.beadId, parsed.repoRef, options.repos)
      if (!found) {
        result.skipped.push(parsed.beadId)
        continue
      }
      if (found.bead.status === 'closed') {
        result.skipped.push(parsed.beadId)
        continue
      }
      await closeBead(found.repoPath, parsed.beadId, reason)
      result.closed.push(parsed.beadId)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      result.errors.push(`${parsed.beadId}: ${message}`)
      console.warn(`[bots] items: failed to auto-close bead ${parsed.beadId}:`, error)
    }
  }

  return result
}
