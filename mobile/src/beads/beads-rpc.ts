import * as z from 'zod'
import { normalizeBeadPriority } from '../../../src/shared/beads/beads-display'
import type {
  BeadComment,
  BeadDetail,
  BeadPriority,
  BeadsCreateInput,
  BeadsDepResult,
  BeadsInitOptions,
  BeadsListFilter,
  BeadsListResult,
  BeadsReadyFilter,
  BeadsRepoEntry,
  BeadsRepoStatus,
  BeadsUpdateInput,
  BeadDependencyType
} from '../../../src/shared/beads/beads-types'
import type { RpcMethodName } from '../../../src/shared/rpc-contract/rpc-params-catalog.generated'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import {
  rpcResultVariant,
  type NamedRpcResultReader
} from '../transport/rpc/rpc-operation-result-reader'

export type BeadsRepoSelector = {
  repoId?: string
  repoPath?: string
}

const PrioritySchema = z.unknown().transform((value): BeadPriority => normalizeBeadPriority(value))

const BeadDependencyRefSchema = z.looseObject({
  id: z.string(),
  title: z.string().catch(''),
  status: z.string().catch('open'),
  priority: PrioritySchema,
  issueType: z.string().catch('task'),
  dependencyType: z.string().catch('blocks')
})

const BeadCommentSchema = z.looseObject({
  id: z.string(),
  issueId: z.string().catch(''),
  author: z.string().catch(''),
  text: z.string().catch(''),
  createdAt: z.string().catch('')
})

const BeadHistoryEntrySchema = z.looseObject({
  commitHash: z.string().catch(''),
  committer: z.string().catch(''),
  commitDate: z.string().catch(''),
  title: z.string().catch(''),
  status: z.string().catch('open'),
  priority: PrioritySchema,
  issueType: z.string().catch('task'),
  assignee: z.string().nullable().catch(null),
  description: z.string().catch('')
})

const BeadSummarySchema = z.looseObject({
  id: z.string(),
  title: z.string().catch(''),
  description: z.string().catch(''),
  status: z.string().catch('open'),
  priority: PrioritySchema,
  issueType: z.string().catch('task'),
  assignee: z.string().nullable().catch(null),
  owner: z.string().nullable().catch(null),
  labels: z.array(z.string()).catch([]),
  parent: z.string().nullable().catch(null),
  createdAt: z.string().catch(''),
  updatedAt: z.string().catch(''),
  startedAt: z.string().nullable().catch(null),
  closedAt: z.string().nullable().catch(null),
  closeReason: z.string().nullable().catch(null),
  dependencyCount: z.number().catch(0),
  dependentCount: z.number().catch(0),
  commentCount: z.number().catch(0)
})

const BeadDetailSchema = BeadSummarySchema.extend({
  notes: z.string().catch(''),
  dependencies: z.array(BeadDependencyRefSchema).catch([]),
  dependents: z.array(BeadDependencyRefSchema).catch([]),
  comments: z.array(BeadCommentSchema).catch([]),
  history: z.array(BeadHistoryEntrySchema).optional().catch(undefined)
})

const BeadStatusSummarySchema = z.looseObject({
  total: z.number().catch(0),
  open: z.number().catch(0),
  inProgress: z.number().catch(0),
  blocked: z.number().catch(0),
  deferred: z.number().catch(0),
  closed: z.number().catch(0),
  ready: z.number().catch(0)
})

const BeadsRepoEntrySchema = z.looseObject({
  repoId: z.string(),
  name: z.string(),
  path: z.string(),
  isFolder: z.boolean().catch(false),
  hasBeads: z.boolean().catch(false)
})

const BeadsRepoStatusSchema = z.looseObject({
  available: z.boolean().catch(false),
  version: z.string().nullable().catch(null),
  initialized: z.boolean().catch(false),
  prefix: z.string().nullable().catch(null),
  databasePath: z.string().nullable().catch(null),
  repoPath: z.string().catch(''),
  summary: BeadStatusSummarySchema.nullable().catch(null),
  error: z.string().optional().catch(undefined)
})

const BeadsListResultSchema = z.looseObject({
  items: z.array(BeadSummarySchema).catch([]),
  status: BeadsRepoStatusSchema
})

const BeadsDepResultSchema = z.looseObject({
  issueId: z.string(),
  dependsOnId: z.string(),
  status: z.enum(['added', 'removed']),
  type: z.string().optional().catch(undefined)
})

function operation<Method extends RpcMethodName, Variant extends string, Value>(
  method: Method,
  read: NamedRpcResultReader<Variant, Value>
) {
  return bindDeferredRpcOperation(
    defineRpcOperation({
      name: method,
      method,
      acceptance: 'require-result-or-throw-message',
      barrier: 'after-caller-barrier',
      read
    })
  )
}

const beadsReposOp = operation(
  'beads.repos',
  rpcResultVariant('beads-repos', z.looseObject({ repos: z.array(BeadsRepoEntrySchema).catch([]) }))
)
const beadsStatusOp = operation(
  'beads.status',
  rpcResultVariant('beads-status', BeadsRepoStatusSchema)
)
const beadsInitOp = operation('beads.init', rpcResultVariant('beads-init', BeadsRepoStatusSchema))
const beadsListOp = operation('beads.list', rpcResultVariant('beads-list', BeadsListResultSchema))
const beadsReadyOp = operation(
  'beads.ready',
  rpcResultVariant('beads-ready', BeadsListResultSchema)
)
const beadsShowOp = operation(
  'beads.show',
  rpcResultVariant('beads-show', z.looseObject({ bead: BeadDetailSchema }))
)
const beadsCreateOp = operation(
  'beads.create',
  rpcResultVariant('beads-create', z.looseObject({ bead: BeadDetailSchema }))
)
const beadsUpdateOp = operation(
  'beads.update',
  rpcResultVariant('beads-update', z.looseObject({ bead: BeadDetailSchema }))
)
const beadsCloseOp = operation(
  'beads.close',
  rpcResultVariant('beads-close', z.looseObject({ bead: BeadDetailSchema }))
)
const beadsReopenOp = operation(
  'beads.reopen',
  rpcResultVariant('beads-reopen', z.looseObject({ bead: BeadDetailSchema }))
)
const beadsCommentOp = operation(
  'beads.comment',
  rpcResultVariant('beads-comment', z.looseObject({ comment: BeadCommentSchema }))
)
const beadsDepAddOp = operation(
  'beads.depAdd',
  rpcResultVariant('beads-dep-add', BeadsDepResultSchema)
)
const beadsDepRemoveOp = operation(
  'beads.depRemove',
  rpcResultVariant('beads-dep-remove', BeadsDepResultSchema)
)

export async function fetchBeadsRepos(client: RpcClient): Promise<BeadsRepoEntry[]> {
  const reply = await beadsReposOp.request(client, {})
  return beadsReposOp.interpret(reply).repos
}

export async function fetchBeadsStatus(
  client: RpcClient,
  repo: BeadsRepoSelector
): Promise<BeadsRepoStatus> {
  const reply = await beadsStatusOp.request(client, repo)
  return beadsStatusOp.interpret(reply)
}

export async function initBeadsRepo(
  client: RpcClient,
  repo: BeadsRepoSelector,
  options: BeadsInitOptions = { stealth: true }
): Promise<BeadsRepoStatus> {
  const reply = await beadsInitOp.request(client, { ...repo, ...options })
  return beadsInitOp.interpret(reply)
}

export async function fetchBeadsList(
  client: RpcClient,
  repo: BeadsRepoSelector,
  filter: BeadsListFilter = {}
): Promise<BeadsListResult> {
  const reply = await beadsListOp.request(client, { ...repo, ...filter })
  return beadsListOp.interpret(reply)
}

export async function fetchBeadsReady(
  client: RpcClient,
  repo: BeadsRepoSelector,
  filter: BeadsReadyFilter = {}
): Promise<BeadsListResult> {
  const reply = await beadsReadyOp.request(client, { ...repo, ...filter })
  return beadsReadyOp.interpret(reply)
}

export async function fetchBeadDetail(
  client: RpcClient,
  repo: BeadsRepoSelector,
  id: string,
  includeHistory = true
): Promise<BeadDetail> {
  const reply = await beadsShowOp.request(client, { ...repo, id, includeHistory })
  return beadsShowOp.interpret(reply).bead
}

export async function createBeadRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  input: BeadsCreateInput
): Promise<BeadDetail> {
  const reply = await beadsCreateOp.request(client, { ...repo, ...input })
  return beadsCreateOp.interpret(reply).bead
}

export async function updateBeadRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  input: BeadsUpdateInput
): Promise<BeadDetail> {
  const reply = await beadsUpdateOp.request(client, { ...repo, ...input })
  return beadsUpdateOp.interpret(reply).bead
}

export async function closeBeadRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  id: string,
  reason?: string
): Promise<BeadDetail> {
  const reply = await beadsCloseOp.request(client, {
    ...repo,
    id,
    ...(reason?.trim() ? { reason: reason.trim() } : {})
  })
  return beadsCloseOp.interpret(reply).bead
}

export async function reopenBeadRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  id: string,
  reason?: string
): Promise<BeadDetail> {
  const reply = await beadsReopenOp.request(client, {
    ...repo,
    id,
    ...(reason?.trim() ? { reason: reason.trim() } : {})
  })
  return beadsReopenOp.interpret(reply).bead
}

export async function addBeadCommentRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  id: string,
  text: string
): Promise<BeadComment> {
  const reply = await beadsCommentOp.request(client, { ...repo, id, text })
  return beadsCommentOp.interpret(reply).comment
}

export async function addBeadDependencyRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  issueId: string,
  dependsOnId: string,
  type: BeadDependencyType = 'blocks'
): Promise<BeadsDepResult> {
  const reply = await beadsDepAddOp.request(client, { ...repo, issueId, dependsOnId, type })
  return beadsDepAddOp.interpret(reply)
}

export async function removeBeadDependencyRpc(
  client: RpcClient,
  repo: BeadsRepoSelector,
  issueId: string,
  dependsOnId: string
): Promise<BeadsDepResult> {
  const reply = await beadsDepRemoveOp.request(client, { ...repo, issueId, dependsOnId })
  return beadsDepRemoveOp.interpret(reply)
}
