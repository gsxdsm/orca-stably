import {
  formatBeadPriorityLabel,
  formatBeadStatusLabel,
  formatBeadTypeLabel
} from '../../shared/beads/beads-display'
import type { BeadDetail } from '../../shared/beads/beads-types'
import type { RuntimeStatus } from '../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { ORCHESTRATION_WORKER_LAUNCH_PREFERENCES_RUNTIME_CAPABILITY } from '../../shared/orchestration/orchestration-runtime-capabilities'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import type { HandlerContext } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { resolveCoordinatorTerminalHandle } from '../orchestration/identity/terminal-identity'
import { refuseAgentServerRoute } from '../orchestration/identity/agent-server-route'
import { getOptionalPositiveIntegerValueFlag } from '../orchestration/numeric-flags'
import { callOrchestrationMutation } from '../orchestration/recovery/mutation-request'
import { explainOlderRuntimeRunRequired } from '../orchestration/recovery/older-runtime-run-binding'
import { withResolvedNextCommands } from '../orchestration/recovery/orchestration-mutation-recovery'
import { isDevCliInvocation } from '../orchestration/recovery/runtime-compatibility'
import { keepWorkerOpen } from '../orchestration/workers/worker-launch-handler'
import { formatWorkerStart } from '../orchestration/workers/worker-output'
import {
  isLiveWorkerStart,
  type WorkerStartAgentReceipt
} from '../orchestration/workers/worker-start-agent-view'
import { reconcileWorkerStartTimeout } from '../orchestration/workers/worker-start-timeout'
import { readWorkerStartWakeNote } from '../orchestration/workers/worker-start-wake-note'
import { repoTargetParams, resolveBeadsTarget, type BeadsRepoTarget } from './beads-target'

const MAX_RECENT_COMMENTS = 8

export type BeadStartWorkerReceipt = {
  bead: BeadDetail
  worker: WorkerStartAgentReceipt & { keptOpen?: true }
}

export function composeBeadWorkerSpec(
  bead: BeadDetail,
  target: BeadsRepoTarget,
  extraSpec?: string
): string {
  const repoDisplay = target.repoPath ?? target.repoName ?? target.repoId ?? '(current repo)'
  const repoFlag = target.repoId
    ? `--repo id:${target.repoId}`
    : target.repoPath
      ? `--path ${JSON.stringify(target.repoPath)}`
      : ''

  const lines: string[] = [
    `# Bead ${bead.id}: ${bead.title}`,
    '',
    `- **ID**: ${bead.id}`,
    `- **Repository**: ${repoDisplay}`,
    `- **Type**: ${formatBeadTypeLabel(bead.issueType)} (${bead.issueType})`,
    `- **Priority**: ${formatBeadPriorityLabel(bead.priority)}`,
    `- **Status**: ${formatBeadStatusLabel(bead.status)} (${bead.status})`
  ]

  if (bead.assignee) {
    lines.push(`- **Assignee**: ${bead.assignee}`)
  }
  if (bead.parent) {
    lines.push(`- **Parent**: ${bead.parent}`)
  }
  if (bead.labels.length > 0) {
    lines.push(`- **Labels**: ${bead.labels.join(', ')}`)
  }

  if (bead.description.trim()) {
    lines.push('', '## Description', bead.description.trim())
  }

  if (bead.notes.trim()) {
    lines.push('', '## Notes', bead.notes.trim())
  }

  const openBlockers = bead.dependencies.filter((dep) => dep.status !== 'closed')
  if (openBlockers.length > 0) {
    lines.push(
      '',
      '## Open Blockers',
      ...openBlockers.map(
        (dep) => `- ${dep.id} [${dep.status}] (${dep.dependencyType}): ${dep.title}`
      )
    )
  }

  const openDependents = bead.dependents.filter((dep) => dep.status !== 'closed')
  if (openDependents.length > 0) {
    lines.push(
      '',
      '## Open Dependents',
      ...openDependents.map(
        (dep) => `- ${dep.id} [${dep.status}] (${dep.dependencyType}): ${dep.title}`
      )
    )
  }

  if (bead.comments.length > 0) {
    const recent = bead.comments.slice(-MAX_RECENT_COMMENTS)
    lines.push(
      '',
      '## Recent Comments',
      ...recent.map((comment) => `- **${comment.author}** (${comment.createdAt}): ${comment.text}`)
    )
  }

  if (extraSpec?.trim()) {
    lines.push('', '## Additional Instructions', extraSpec.trim())
  }

  const closeCmd = repoFlag
    ? `orca beads close ${bead.id} ${repoFlag} --reason "<summary>"`
    : `orca beads close ${bead.id} --reason "<summary>"`
  const commentCmd = repoFlag
    ? `orca beads comment ${bead.id} "<update>" ${repoFlag}`
    : `orca beads comment ${bead.id} "<update>"`

  lines.push(
    '',
    '## Completion Instructions',
    `1. Implement and verify the work described in bead ${bead.id}.`,
    `2. When finished, close the bead with \`${closeCmd}\` (or add a progress comment with \`${commentCmd}\` if blocked).`,
    '3. Report your results back to the coordinator via `worker_done`.'
  )

  return lines.join('\n')
}

export function formatBeadStartWorkerReceipt(receipt: BeadStartWorkerReceipt): string {
  const lines = [
    `Bead: ${receipt.bead.id} [${receipt.bead.status}] ${receipt.bead.title}`,
    formatWorkerStart(receipt.worker)
  ]
  if (receipt.worker.keptOpen) {
    lines.push('Kept open after it finishes')
  }
  return lines.join('\n')
}

export async function handleBeadsStartWorker(ctx: HandlerContext): Promise<void> {
  const { flags, client, cwd, json } = ctx
  const wakeNote = await readWorkerStartWakeNote(client)
  await refuseAgentServerRoute('worker-start', ctx)

  const id = getRequiredStringFlag(flags, 'id').trim()
  if (!id) {
    throw new RuntimeClientError('invalid_argument', 'Bead ID is required.')
  }

  const model = getOptionalStringFlag(flags, 'model')
  const effort = getOptionalStringFlag(flags, 'effort')
  if (model || effort) {
    const status = await client.call<RuntimeStatus>('status.get')
    if (
      !status.result.capabilities?.includes(
        ORCHESTRATION_WORKER_LAUNCH_PREFERENCES_RUNTIME_CAPABILITY
      )
    ) {
      throw new RuntimeClientError(
        'incompatible_runtime',
        'The connected Orca runtime does not support worker model or effort overrides. Update or restart Orca and try again.'
      )
    }
  }

  const target = await resolveBeadsTarget(flags, cwd, client)
  const targetParams = repoTargetParams(target)

  const shown = await client.call<{ bead: BeadDetail }>('beads.show', {
    ...targetParams,
    id,
    includeHistory: false
  })
  let bead = shown.result.bead

  if (bead.status === 'open') {
    const updated = await client.call<{ bead: BeadDetail }>('beads.update', {
      ...targetParams,
      id,
      status: 'in_progress'
    })
    bead = updated.result.bead
  }

  const extraSpec = await readTextOrFileFlag(flags, cwd, 'spec', false)
  const spec = composeBeadWorkerSpec(bead, target, extraSpec)
  const item = getOptionalStringFlag(flags, 'item')
  const worktree = getOptionalStringFlag(flags, 'worktree')
  const needsRepoForWorktree = worktree === 'new-child' || worktree === 'new-top-level'
  const repoForWorker =
    needsRepoForWorktree && target.repoId
      ? `id:${target.repoId}`
      : needsRepoForWorktree
        ? getOptionalStringFlag(flags, 'repo')
        : undefined

  const params = {
    spec,
    taskTitle: `${bead.id}: ${bead.title}`,
    ...(item ? { origin: `bot-item:${item}` } : {}),
    on: getOptionalStringFlag(flags, 'on'),
    worktree,
    name: getOptionalStringFlag(flags, 'name'),
    ...(repoForWorker ? { repo: repoForWorker } : {}),
    baseBranch: getOptionalStringFlag(flags, 'base-branch'),
    displayName: getOptionalStringFlag(flags, 'display-name'),
    comment: getOptionalStringFlag(flags, 'comment'),
    setup: getOptionalStringFlag(flags, 'setup'),
    agent: getOptionalStringFlag(flags, 'agent'),
    model,
    effort,
    timeoutMs: getOptionalPositiveIntegerValueFlag(flags, 'timeout-ms'),
    run: getOptionalStringFlag(flags, 'run'),
    from: await resolveCoordinatorTerminalHandle(flags, cwd, client),
    devMode: isDevCliInvocation()
  }

  const result = await callOrchestrationMutation<WorkerStartAgentReceipt>(
    client,
    flags,
    'orchestration.workerStart',
    params
  )
    .catch(async (error: unknown) => {
      if (!flags.has('retry-request')) {
        const recovered = await reconcileWorkerStartTimeout(client, error)
        if (recovered) {
          return recovered
        }
      }
      throw await explainOlderRuntimeRunRequired(client, error)
    })
    .finally(() => {
      if (wakeNote) {
        process.stderr.write(`${wakeNote}\n`)
      }
    })

  if (result.result.state !== 'ready') {
    process.exitCode = 1
  }

  const startsInNewWorkspace = worktree === 'new-child' || worktree === 'new-top-level'
  const keepOpenState =
    (flags.has('keep-open') || (result.result.keepOpenByDefault ?? startsInNewWorkspace)) &&
    isLiveWorkerStart(result.result)
      ? await keepWorkerOpen(client, result.result.dispatchId)
      : undefined

  const worker = {
    ...withResolvedNextCommands(result.result),
    ...(keepOpenState === 'retained' ? { keptOpen: true as const } : {})
  }

  printResult({ ...result, result: { bead, worker } }, json, formatBeadStartWorkerReceipt)
}
