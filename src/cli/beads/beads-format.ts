import {
  formatBeadPriorityCode,
  formatBeadPriorityLabel,
  formatBeadStatusLabel,
  formatBeadTypeLabel
} from '../../shared/beads/beads-display'
import type {
  BeadComment,
  BeadDetail,
  BeadsDepResult,
  BeadsListResult,
  BeadsRepoEntry,
  BeadsRepoStatus,
  BeadSummary
} from '../../shared/beads/beads-types'

export function formatBeadsRepos(result: { repos: BeadsRepoEntry[] }): string {
  if (result.repos.length === 0) {
    return 'No local repositories registered in Orca.'
  }
  return result.repos
    .map(
      (repo) =>
        `${repo.name}\t${repo.hasBeads ? 'beads' : 'no-beads'}\t${repo.repoId}\t${repo.path}`
    )
    .join('\n')
}

export function formatBeadsStatus(status: BeadsRepoStatus): string {
  const lines = [
    `Repository: ${status.repoPath}`,
    `bd CLI: ${status.available ? (status.version ?? 'available') : 'not available'}`,
    `Initialized: ${status.initialized ? 'yes' : 'no'}`
  ]
  if (status.prefix) {
    lines.push(`Prefix: ${status.prefix}`)
  }
  if (status.databasePath) {
    lines.push(`Database: ${status.databasePath}`)
  }
  if (status.summary) {
    const s = status.summary
    lines.push(
      `Counts: total=${s.total} ready=${s.ready} open=${s.open} in_progress=${s.inProgress} blocked=${s.blocked} deferred=${s.deferred} closed=${s.closed}`
    )
  }
  if (status.error) {
    lines.push(`Error: ${status.error}`)
  }
  return lines.join('\n')
}

function formatBeadRow(item: BeadSummary): string {
  const labels = item.labels.length > 0 ? ` [${item.labels.join(', ')}]` : ''
  const assignee = item.assignee ? ` @${item.assignee}` : ''
  return `${item.id}\t${formatBeadPriorityCode(item.priority)}\t${item.status}\t${item.issueType}\t${item.title}${assignee}${labels}`
}

export function formatBeadsList(result: BeadsListResult): string {
  if (!result.status.available) {
    return `bd CLI is not available${result.status.error ? `: ${result.status.error}` : '.'}`
  }
  if (!result.status.initialized) {
    return `Beads is not initialized in ${result.status.repoPath}. Run \`orca beads init\` first.`
  }
  if (result.items.length === 0) {
    return 'No beads found.'
  }
  return result.items.map(formatBeadRow).join('\n')
}

export function formatBeadDetail(result: { bead: BeadDetail }): string {
  const { bead } = result
  const lines = [
    `${bead.id} · ${bead.title}`,
    `Status: ${formatBeadStatusLabel(bead.status)} (${bead.status}) · Priority: ${formatBeadPriorityLabel(bead.priority)} · Type: ${formatBeadTypeLabel(bead.issueType)}`
  ]
  if (bead.assignee) {
    lines.push(`Assignee: ${bead.assignee}`)
  }
  if (bead.parent) {
    lines.push(`Parent: ${bead.parent}`)
  }
  if (bead.labels.length > 0) {
    lines.push(`Labels: ${bead.labels.join(', ')}`)
  }
  if (bead.closeReason) {
    lines.push(`Close reason: ${bead.closeReason}`)
  }
  if (bead.description.trim()) {
    lines.push('', 'Description:', bead.description.trim())
  }
  if (bead.notes.trim()) {
    lines.push('', 'Notes:', bead.notes.trim())
  }
  if (bead.dependencies.length > 0) {
    lines.push(
      '',
      'Dependencies:',
      ...bead.dependencies.map(
        (dep) => `  - ${dep.id} [${dep.status}] (${dep.dependencyType}) ${dep.title}`
      )
    )
  }
  if (bead.dependents.length > 0) {
    lines.push(
      '',
      'Dependents:',
      ...bead.dependents.map(
        (dep) => `  - ${dep.id} [${dep.status}] (${dep.dependencyType}) ${dep.title}`
      )
    )
  }
  if (bead.comments.length > 0) {
    lines.push(
      '',
      'Comments:',
      ...bead.comments.map(
        (comment) => `  - ${comment.author} (${comment.createdAt}): ${comment.text}`
      )
    )
  }
  if (bead.history && bead.history.length > 0) {
    lines.push(
      '',
      'History:',
      ...bead.history.map(
        (entry) =>
          `  - ${entry.commitDate} ${entry.committer} (${entry.commitHash.slice(0, 7)}): ${entry.status} · ${entry.title}`
      )
    )
  }
  return lines.join('\n')
}

export function formatBeadComment(result: { comment: BeadComment }): string {
  const { comment } = result
  return `Added comment ${comment.id} on ${comment.issueId} by ${comment.author}: ${comment.text}`
}

export function formatBeadDepResult(result: BeadsDepResult): string {
  const verb = result.status === 'added' ? 'Added' : 'Removed'
  const type = result.type ? ` (${result.type})` : ''
  return `${verb} dependency${type}: ${result.issueId} -> ${result.dependsOnId}`
}
