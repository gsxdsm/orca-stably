import type {
  BeadComment,
  BeadDependencyType,
  BeadDetail,
  BeadsCreateInput,
  BeadsDepResult,
  BeadsUpdateInput
} from '../../shared/beads/beads-types'
import { BeadsError, runBdJson } from './bd-runner'
import { normalizeBeadComment, normalizeBeadDetail } from './beads-json-normalizer'
import { assertSafeBeadIdentifier, showBead, unwrapSingleBeadResult } from './beads-queries'

export { getStatus, initStealth, listBeads, listReady, listRepos, showBead } from './beads-queries'

type RawDepResult = {
  issue_id?: string
  depends_on_id?: string
  status?: string
  type?: string
}

export async function createBead(repoPath: string, input: BeadsCreateInput): Promise<BeadDetail> {
  const title = input.title.trim()
  if (!title) {
    throw new BeadsError('invalid_argument', 'Title is required.')
  }

  const blocks = (input.blocks ?? []).map((id) => assertSafeBeadIdentifier(id, 'Blocks ID'))
  const blockedBy = (input.blockedBy ?? []).map((id) =>
    assertSafeBeadIdentifier(id, 'Blocked-by ID')
  )

  // Pass title via --title=<value> so titles starting with "-" are never parsed as CLI flags.
  const args = ['create', '--json', `--title=${title}`]
  if (input.type) {
    args.push(`--type=${input.type}`)
  }
  if (input.priority !== undefined) {
    args.push(`--priority=${input.priority}`)
  }
  if (input.description !== undefined) {
    args.push(`--description=${input.description}`)
  }
  if (input.assignee) {
    args.push(`--assignee=${input.assignee}`)
  }
  if (input.labels && input.labels.length > 0) {
    args.push(`--labels=${input.labels.join(',')}`)
  }
  if (input.parent) {
    args.push(`--parent=${assertSafeBeadIdentifier(input.parent, 'Parent ID')}`)
  }

  const raw = await runBdJson<unknown>(repoPath, args)
  const created = unwrapSingleBeadResult(raw)
  if (!created) {
    throw new BeadsError('bd_command_failed', 'bd create returned an empty response.')
  }
  const detail = normalizeBeadDetail(created)

  for (const blockerId of blockedBy) {
    await addDependency(repoPath, detail.id, blockerId, 'blocks')
  }
  for (const blockedId of blocks) {
    await addDependency(repoPath, blockedId, detail.id, 'blocks')
  }

  if (blocks.length > 0 || blockedBy.length > 0) {
    return showBead(repoPath, detail.id)
  }
  return detail
}

export async function updateBead(repoPath: string, input: BeadsUpdateInput): Promise<BeadDetail> {
  const safeId = assertSafeBeadIdentifier(input.id, 'Bead ID')
  const args = ['update', safeId, '--json']
  let hasChanges = false

  if (input.title !== undefined) {
    args.push(`--title=${input.title}`)
    hasChanges = true
  }
  if (input.description !== undefined) {
    args.push(`--description=${input.description}`)
    hasChanges = true
  }
  if (input.notes !== undefined) {
    args.push(`--notes=${input.notes}`)
    hasChanges = true
  }
  if (input.status !== undefined) {
    args.push(`--status=${input.status}`)
    hasChanges = true
  }
  if (input.priority !== undefined) {
    args.push(`--priority=${input.priority}`)
    hasChanges = true
  }
  if (input.type !== undefined) {
    args.push(`--type=${input.type}`)
    hasChanges = true
  }
  if (input.assignee !== undefined) {
    args.push(`--assignee=${input.assignee}`)
    hasChanges = true
  }
  if (input.addLabels && input.addLabels.length > 0) {
    for (const label of input.addLabels) {
      args.push(`--add-label=${label}`)
    }
    hasChanges = true
  }
  if (input.removeLabels && input.removeLabels.length > 0) {
    for (const label of input.removeLabels) {
      args.push(`--remove-label=${label}`)
    }
    hasChanges = true
  }

  if (!hasChanges) {
    return showBead(repoPath, safeId)
  }

  await runBdJson<unknown>(repoPath, args)
  return showBead(repoPath, safeId)
}

export async function closeBead(
  repoPath: string,
  id: string,
  reason?: string
): Promise<BeadDetail> {
  const safeId = assertSafeBeadIdentifier(id, 'Bead ID')
  const args = ['close', safeId, '--force', '--json']
  if (reason?.trim()) {
    args.push(`--reason=${reason.trim()}`)
  }
  await runBdJson<unknown>(repoPath, args)
  return showBead(repoPath, safeId)
}

export async function reopenBead(
  repoPath: string,
  id: string,
  reason?: string
): Promise<BeadDetail> {
  const safeId = assertSafeBeadIdentifier(id, 'Bead ID')
  const args = ['reopen', safeId, '--json']
  if (reason?.trim()) {
    args.push(`--reason=${reason.trim()}`)
  }
  await runBdJson<unknown>(repoPath, args)
  return showBead(repoPath, safeId)
}

export async function addComment(repoPath: string, id: string, text: string): Promise<BeadComment> {
  const safeId = assertSafeBeadIdentifier(id, 'Bead ID')
  if (!text.trim()) {
    throw new BeadsError('invalid_argument', 'Comment text is required.')
  }
  const raw = await runBdJson<unknown>(repoPath, ['comments', 'add', '--json', '--', safeId, text])
  const normalized = normalizeBeadComment(unwrapSingleBeadResult(raw))
  if (!normalized) {
    throw new BeadsError('bd_command_failed', 'bd comments add returned an invalid comment.')
  }
  return normalized
}

export async function addDependency(
  repoPath: string,
  issueId: string,
  dependsOnId: string,
  type: BeadDependencyType = 'blocks'
): Promise<BeadsDepResult> {
  const safeIssueId = assertSafeBeadIdentifier(issueId, 'Issue ID')
  const safeDependsOnId = assertSafeBeadIdentifier(dependsOnId, 'Dependency ID')
  const raw = await runBdJson<RawDepResult>(repoPath, [
    'dep',
    'add',
    safeIssueId,
    safeDependsOnId,
    `--type=${type}`,
    '--json'
  ])
  return {
    issueId: raw?.issue_id ?? safeIssueId,
    dependsOnId: raw?.depends_on_id ?? safeDependsOnId,
    status: 'added',
    type: raw?.type ?? type
  }
}

export async function removeDependency(
  repoPath: string,
  issueId: string,
  dependsOnId: string
): Promise<BeadsDepResult> {
  const safeIssueId = assertSafeBeadIdentifier(issueId, 'Issue ID')
  const safeDependsOnId = assertSafeBeadIdentifier(dependsOnId, 'Dependency ID')
  const raw = await runBdJson<RawDepResult>(repoPath, [
    'dep',
    'remove',
    safeIssueId,
    safeDependsOnId,
    '--json'
  ])
  return {
    issueId: raw?.issue_id ?? safeIssueId,
    dependsOnId: raw?.depends_on_id ?? safeDependsOnId,
    status: 'removed'
  }
}
