import type {
  BeadComment,
  BeadDetail,
  BeadsDepResult,
  BeadsListResult,
  BeadsRepoEntry,
  BeadsRepoStatus
} from '../../shared/beads/beads-types'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import {
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getOptionalStringFlagAllowingEmpty,
  getRepeatedStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  formatBeadComment,
  formatBeadDepResult,
  formatBeadDetail,
  formatBeadsList,
  formatBeadsRepos,
  formatBeadsStatus
} from './beads-format'
import {
  parseBeadDepTypeFlag,
  parseBeadPriorityFlag,
  parseBeadStatusFlag,
  repoTargetParams,
  resolveBeadsTarget
} from './beads-target'
import { handleBeadsStartWorker } from './beads-worker-spec'

export const BEADS_HANDLERS: Record<string, CommandHandler> = {
  'beads repos': async ({ client, json }) => {
    const response = await client.call<{ repos: BeadsRepoEntry[] }>('beads.repos')
    printResult(response, json, formatBeadsRepos)
  },

  'beads status': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const response = await client.call<BeadsRepoStatus>('beads.status', repoTargetParams(target))
    printResult(response, json, formatBeadsStatus)
  },

  'beads init': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const prefix = getOptionalStringFlag(flags, 'prefix')
    const stealth = !flags.has('no-stealth')
    const response = await client.call<BeadsRepoStatus>('beads.init', {
      ...repoTargetParams(target),
      stealth,
      ...(prefix ? { prefix } : {})
    })
    printResult(response, json, formatBeadsStatus)
  },

  'beads ready': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const response = await client.call<BeadsListResult>('beads.ready', {
      ...repoTargetParams(target),
      type: getOptionalStringFlag(flags, 'type'),
      priority: parseBeadPriorityFlag(flags),
      assignee: getOptionalStringFlag(flags, 'assignee'),
      label: getOptionalStringFlag(flags, 'label'),
      limit: getOptionalPositiveIntegerFlag(flags, 'limit')
    })
    printResult(response, json, formatBeadsList)
  },

  'beads list': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const response = await client.call<BeadsListResult>('beads.list', {
      ...repoTargetParams(target),
      status: parseBeadStatusFlag(flags, true),
      type: getOptionalStringFlag(flags, 'type'),
      priority: parseBeadPriorityFlag(flags),
      assignee: getOptionalStringFlag(flags, 'assignee'),
      label: getOptionalStringFlag(flags, 'label'),
      parent: getOptionalStringFlag(flags, 'parent'),
      search: getOptionalStringFlag(flags, 'search'),
      limit: getOptionalPositiveIntegerFlag(flags, 'limit')
    })
    printResult(response, json, formatBeadsList)
  },

  'beads show': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const id = getRequiredStringFlag(flags, 'id').trim()
    const response = await client.call<{ bead: BeadDetail }>('beads.show', {
      ...repoTargetParams(target),
      id,
      includeHistory: flags.has('history')
    })
    printResult(response, json, formatBeadDetail)
  },

  'beads create': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const title = getRequiredStringFlag(flags, 'title').trim()
    if (!title) {
      throw new RuntimeClientError('invalid_argument', 'Title is required.')
    }
    const description = await readTextOrFileFlag(flags, cwd, 'description', false)
    const labels = getRepeatedStringFlag(flags, 'label')
    const blocks = getRepeatedStringFlag(flags, 'blocks')
    const blockedBy = getRepeatedStringFlag(flags, 'blocked-by')
    const response = await client.call<{ bead: BeadDetail }>('beads.create', {
      ...repoTargetParams(target),
      title,
      ...(description !== undefined ? { description } : {}),
      type: getOptionalStringFlag(flags, 'type'),
      priority: parseBeadPriorityFlag(flags),
      assignee: getOptionalStringFlag(flags, 'assignee'),
      ...(labels.length > 0 ? { labels } : {}),
      parent: getOptionalStringFlag(flags, 'parent'),
      ...(blocks.length > 0 ? { blocks } : {}),
      ...(blockedBy.length > 0 ? { blockedBy } : {})
    })
    printResult(response, json, formatBeadDetail)
  },

  'beads update': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const id = getRequiredStringFlag(flags, 'id').trim()
    const description = await readTextOrFileFlag(flags, cwd, 'description', false)
    const addLabels = getRepeatedStringFlag(flags, 'add-label')
    const removeLabels = getRepeatedStringFlag(flags, 'remove-label')
    const response = await client.call<{ bead: BeadDetail }>('beads.update', {
      ...repoTargetParams(target),
      id,
      title: getOptionalStringFlag(flags, 'title'),
      ...(description !== undefined ? { description } : {}),
      notes: getOptionalStringFlagAllowingEmpty(flags, 'notes'),
      status: parseBeadStatusFlag(flags, false),
      priority: parseBeadPriorityFlag(flags),
      type: getOptionalStringFlag(flags, 'type'),
      assignee: getOptionalStringFlagAllowingEmpty(flags, 'assignee'),
      ...(addLabels.length > 0 ? { addLabels } : {}),
      ...(removeLabels.length > 0 ? { removeLabels } : {})
    })
    printResult(response, json, formatBeadDetail)
  },

  'beads close': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const id = getRequiredStringFlag(flags, 'id').trim()
    const response = await client.call<{ bead: BeadDetail }>('beads.close', {
      ...repoTargetParams(target),
      id,
      reason: getOptionalStringFlag(flags, 'reason')
    })
    printResult(response, json, formatBeadDetail)
  },

  'beads reopen': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const id = getRequiredStringFlag(flags, 'id').trim()
    const response = await client.call<{ bead: BeadDetail }>('beads.reopen', {
      ...repoTargetParams(target),
      id,
      reason: getOptionalStringFlag(flags, 'reason')
    })
    printResult(response, json, formatBeadDetail)
  },

  'beads comment': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const id = getRequiredStringFlag(flags, 'id').trim()
    const text = await readTextOrFileFlag(flags, cwd, 'text', true)
    if (!text?.trim()) {
      throw new RuntimeClientError('invalid_argument', 'Comment text is required.')
    }
    const response = await client.call<{ comment: BeadComment }>('beads.comment', {
      ...repoTargetParams(target),
      id,
      text
    })
    printResult(response, json, formatBeadComment)
  },

  'beads dep add': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const issueId = getRequiredStringFlag(flags, 'issue-id').trim()
    const dependsOnId = getRequiredStringFlag(flags, 'depends-on-id').trim()
    const response = await client.call<BeadsDepResult>('beads.depAdd', {
      ...repoTargetParams(target),
      issueId,
      dependsOnId,
      type: parseBeadDepTypeFlag(flags)
    })
    printResult(response, json, formatBeadDepResult)
  },

  'beads dep remove': async ({ flags, client, cwd, json }) => {
    const target = await resolveBeadsTarget(flags, cwd, client)
    const issueId = getRequiredStringFlag(flags, 'issue-id').trim()
    const dependsOnId = getRequiredStringFlag(flags, 'depends-on-id').trim()
    const response = await client.call<BeadsDepResult>('beads.depRemove', {
      ...repoTargetParams(target),
      issueId,
      dependsOnId
    })
    printResult(response, json, formatBeadDepResult)
  },

  'beads start-worker': handleBeadsStartWorker
}
