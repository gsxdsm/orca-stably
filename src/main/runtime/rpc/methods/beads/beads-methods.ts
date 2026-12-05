import { stat } from 'node:fs/promises'
import {
  addComment,
  addDependency,
  closeBead,
  createBead,
  getStatus,
  initStealth,
  listBeads,
  listReady,
  listRepos,
  removeDependency,
  reopenBead,
  showBead,
  updateBead
} from '../../../../beads/beads-service'
import {
  BeadsCloseParams,
  BeadsCommentParams,
  BeadsCreateParams,
  BeadsDepParams,
  BeadsInitParams,
  BeadsListParams,
  BeadsReadyParams,
  BeadsReopenParams,
  BeadsReposParams,
  BeadsShowParams,
  BeadsStatusParams,
  BeadsUpdateParams
} from '../../../../../shared/rpc-contract/beads/beads-params'
import { getRepoRoutingConnectionId } from '../../../../../shared/execution-host/execution-host'
import { defineMethod, InvalidArgumentError, notShared, type RpcContext } from '../../core'

type RepoTargetParams = {
  repoId?: string
  repoPath?: string
}

async function assertDirectoryExists(dirPath: string): Promise<string> {
  try {
    const info = await stat(dirPath)
    if (!info.isDirectory()) {
      throw new InvalidArgumentError(`Path is not a directory: ${dirPath}`)
    }
    return dirPath
  } catch (err) {
    if (err instanceof InvalidArgumentError) {
      throw err
    }
    throw new InvalidArgumentError(`Repository directory does not exist: ${dirPath}`)
  }
}

async function resolveBeadsRepoPath(
  params: RepoTargetParams,
  context: RpcContext
): Promise<string> {
  if (params.repoId) {
    const visible = context.runtime.listVisibleRepos().find((repo) => repo.id === params.repoId)
    if (visible) {
      return assertDirectoryExists(visible.path)
    }
    try {
      const repo = await context.runtime.showRepo(params.repoId)
      return await assertDirectoryExists(repo.path)
    } catch {
      throw new InvalidArgumentError(`Unknown repository: ${params.repoId}`)
    }
  }

  if (params.repoPath) {
    return assertDirectoryExists(params.repoPath)
  }

  throw new InvalidArgumentError('Provide repoId or repoPath to target a repository.')
}

export const BEADS_METHODS = [
  defineMethod({
    name: 'beads.repos',
    ...notShared('workspace'),
    params: BeadsReposParams,
    handler: async (_params, context) => {
      const localRepos = context.runtime
        .listVisibleRepos()
        .filter((repo) => !getRepoRoutingConnectionId(repo))
      return { repos: await listRepos(localRepos) }
    }
  }),
  defineMethod({
    name: 'beads.status',
    ...notShared('workspace'),
    params: BeadsStatusParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return getStatus(repoPath)
    }
  }),
  defineMethod({
    name: 'beads.init',
    ...notShared('workspace'),
    params: BeadsInitParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return initStealth(repoPath, {
        stealth: params.stealth,
        prefix: params.prefix
      })
    }
  }),
  defineMethod({
    name: 'beads.list',
    ...notShared('workspace'),
    params: BeadsListParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return listBeads(repoPath, {
        status: params.status,
        type: params.type,
        priority: params.priority,
        assignee: params.assignee,
        label: params.label,
        parent: params.parent,
        search: params.search,
        limit: params.limit
      })
    }
  }),
  defineMethod({
    name: 'beads.ready',
    ...notShared('workspace'),
    params: BeadsReadyParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return listReady(repoPath, {
        type: params.type,
        priority: params.priority,
        assignee: params.assignee,
        label: params.label,
        limit: params.limit
      })
    }
  }),
  defineMethod({
    name: 'beads.show',
    ...notShared('workspace'),
    params: BeadsShowParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return { bead: await showBead(repoPath, params.id, params.includeHistory ?? false) }
    }
  }),
  defineMethod({
    name: 'beads.create',
    ...notShared('workspace'),
    params: BeadsCreateParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return {
        bead: await createBead(repoPath, {
          title: params.title,
          description: params.description,
          type: params.type,
          priority: params.priority,
          assignee: params.assignee,
          labels: params.labels,
          parent: params.parent,
          blocks: params.blocks,
          blockedBy: params.blockedBy
        })
      }
    }
  }),
  defineMethod({
    name: 'beads.update',
    ...notShared('workspace'),
    params: BeadsUpdateParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return {
        bead: await updateBead(repoPath, {
          id: params.id,
          title: params.title,
          description: params.description,
          notes: params.notes,
          status: params.status,
          priority: params.priority,
          type: params.type,
          assignee: params.assignee,
          addLabels: params.addLabels,
          removeLabels: params.removeLabels
        })
      }
    }
  }),
  defineMethod({
    name: 'beads.close',
    ...notShared('workspace'),
    params: BeadsCloseParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return { bead: await closeBead(repoPath, params.id, params.reason) }
    }
  }),
  defineMethod({
    name: 'beads.reopen',
    ...notShared('workspace'),
    params: BeadsReopenParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return { bead: await reopenBead(repoPath, params.id, params.reason) }
    }
  }),
  defineMethod({
    name: 'beads.comment',
    ...notShared('workspace'),
    params: BeadsCommentParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return { comment: await addComment(repoPath, params.id, params.text) }
    }
  }),
  defineMethod({
    name: 'beads.depAdd',
    ...notShared('workspace'),
    params: BeadsDepParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return addDependency(repoPath, params.issueId, params.dependsOnId, params.type)
    }
  }),
  defineMethod({
    name: 'beads.depRemove',
    ...notShared('workspace'),
    params: BeadsDepParams,
    handler: async (params, context) => {
      const repoPath = await resolveBeadsRepoPath(params, context)
      return removeDependency(repoPath, params.issueId, params.dependsOnId)
    }
  })
] as const
