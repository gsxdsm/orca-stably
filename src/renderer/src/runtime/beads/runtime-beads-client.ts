import type {
  BeadComment,
  BeadDependencyType,
  BeadDetail,
  BeadsCreateInput,
  BeadsDepResult,
  BeadsInitOptions,
  BeadsListFilter,
  BeadsListResult,
  BeadsReadyFilter,
  BeadsRepoEntry,
  BeadsRepoStatus,
  BeadsUpdateInput
} from '../../../../shared/beads/beads-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'

export const LOCAL_RUNTIME_CLIENT_TARGET: RuntimeClientTarget = { kind: 'local' }

export type BeadsRepoTarget = {
  repoId?: string
  repoPath?: string
}

function call<T>(
  target: RuntimeClientTarget,
  method: string,
  params: Readonly<Record<string, unknown>> = {}
): Promise<T> {
  return callRuntimeRpc<T>(target, `beads.${method}`, params)
}

export async function listBeadsRepos(
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsRepoEntry[]> {
  const result = await call<{ repos: BeadsRepoEntry[] }>(target, 'repos')
  return result.repos
}

export function getBeadsStatus(
  repo: BeadsRepoTarget,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsRepoStatus> {
  return call<BeadsRepoStatus>(target, 'status', repo)
}

export function initBeadsRepo(
  repo: BeadsRepoTarget,
  options: BeadsInitOptions = { stealth: true },
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsRepoStatus> {
  return call<BeadsRepoStatus>(target, 'init', {
    ...repo,
    ...(options.stealth !== undefined ? { stealth: options.stealth } : {}),
    ...(options.prefix ? { prefix: options.prefix } : {})
  })
}

export function listBeads(
  repo: BeadsRepoTarget,
  filter: BeadsListFilter = {},
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsListResult> {
  return call<BeadsListResult>(target, 'list', {
    ...repo,
    ...filter
  })
}

export function listReadyBeads(
  repo: BeadsRepoTarget,
  filter: BeadsReadyFilter = {},
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsListResult> {
  return call<BeadsListResult>(target, 'ready', {
    ...repo,
    ...filter
  })
}

export async function showBead(
  repo: BeadsRepoTarget,
  id: string,
  options: { includeHistory?: boolean } = {},
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadDetail> {
  const result = await call<{ bead: BeadDetail }>(target, 'show', {
    ...repo,
    id,
    ...(options.includeHistory !== undefined ? { includeHistory: options.includeHistory } : {})
  })
  return result.bead
}

export async function createBead(
  repo: BeadsRepoTarget,
  input: BeadsCreateInput,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadDetail> {
  const result = await call<{ bead: BeadDetail }>(target, 'create', {
    ...repo,
    ...input
  })
  return result.bead
}

export async function updateBead(
  repo: BeadsRepoTarget,
  input: BeadsUpdateInput,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadDetail> {
  const result = await call<{ bead: BeadDetail }>(target, 'update', {
    ...repo,
    ...input
  })
  return result.bead
}

export async function closeBead(
  repo: BeadsRepoTarget,
  id: string,
  reason?: string,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadDetail> {
  const result = await call<{ bead: BeadDetail }>(target, 'close', {
    ...repo,
    id,
    ...(reason ? { reason } : {})
  })
  return result.bead
}

export async function reopenBead(
  repo: BeadsRepoTarget,
  id: string,
  reason?: string,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadDetail> {
  const result = await call<{ bead: BeadDetail }>(target, 'reopen', {
    ...repo,
    id,
    ...(reason ? { reason } : {})
  })
  return result.bead
}

export async function addBeadComment(
  repo: BeadsRepoTarget,
  id: string,
  text: string,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadComment> {
  const result = await call<{ comment: BeadComment }>(target, 'comment', {
    ...repo,
    id,
    text
  })
  return result.comment
}

export function addBeadDependency(
  repo: BeadsRepoTarget,
  issueId: string,
  dependsOnId: string,
  type?: BeadDependencyType,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsDepResult> {
  return call<BeadsDepResult>(target, 'depAdd', {
    ...repo,
    issueId,
    dependsOnId,
    ...(type ? { type } : {})
  })
}

export function removeBeadDependency(
  repo: BeadsRepoTarget,
  issueId: string,
  dependsOnId: string,
  target: RuntimeClientTarget = LOCAL_RUNTIME_CLIENT_TARGET
): Promise<BeadsDepResult> {
  return call<BeadsDepResult>(target, 'depRemove', {
    ...repo,
    issueId,
    dependsOnId
  })
}
