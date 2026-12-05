import { describe, expect, it, vi } from 'vitest'
import type { BeadDetail, BeadsRepoEntry } from '../../shared/beads/beads-types'
import {
  normalizeCommandPositionals,
  parseArgs,
  REPEATED_FLAG_SEPARATOR,
  validateCommandAndFlags
} from '../arguments/args'
import type { HandlerContext } from '../dispatch/dispatch'
import { COMMAND_SPECS } from '../specs'
import { BEADS_HANDLERS } from './beads'
import { matchBeadsRepoSelector, resolveBeadsTarget } from './beads-target'
import { composeBeadWorkerSpec } from './beads-worker-spec'

const SAMPLE_REPOS: BeadsRepoEntry[] = [
  {
    repoId: 'repo_1',
    name: 'orca',
    path: '/Users/test/Projects/orca',
    isFolder: false,
    hasBeads: true
  },
  {
    repoId: 'repo_2',
    name: 'docs',
    path: '/Users/test/Projects/docs',
    isFolder: true,
    hasBeads: false
  }
]

const SAMPLE_BEAD: BeadDetail = {
  id: 'bd-a1b2',
  title: 'Fix login redirect',
  description: 'Redirects fail when query string contains encoded slashes.',
  notes: 'Check auth middleware first.',
  status: 'open',
  priority: 1,
  issueType: 'bug',
  assignee: 'alice',
  owner: null,
  labels: ['auth', 'p1'],
  parent: 'bd-epic1',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T12:00:00Z',
  startedAt: null,
  closedAt: null,
  closeReason: null,
  dependencyCount: 1,
  dependentCount: 1,
  commentCount: 1,
  dependencies: [
    {
      id: 'bd-0001',
      title: 'Normalize callback URL',
      status: 'open',
      priority: 1,
      issueType: 'task',
      dependencyType: 'blocks'
    }
  ],
  dependents: [
    {
      id: 'bd-0002',
      title: 'Ship OAuth v2',
      status: 'open',
      priority: 2,
      issueType: 'feature',
      dependencyType: 'blocks'
    }
  ],
  comments: [
    {
      id: 'c1',
      issueId: 'bd-a1b2',
      author: 'bob',
      text: 'Reproduced on Safari.',
      createdAt: '2026-12-02T11:00:00Z'
    }
  ]
}

function makeContext(
  flags: Record<string, string | boolean>,
  call: (method: string, params?: unknown) => Promise<{ ok: true; result: unknown }>,
  cwd = '/Users/test/Projects/orca'
): HandlerContext {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: beads handlers use only cwd, json, flags, and client.
  return {
    cwd,
    json: true,
    flags: new Map<string, string | boolean>(Object.entries(flags)),
    client: {
      isRemote: false,
      call
    }
  } as unknown as HandlerContext
}

function parseBeadsCommand(argv: string[]) {
  const parsed = parseArgs(
    argv,
    COMMAND_SPECS.map((spec) => spec.path),
    COMMAND_SPECS
  )
  const normalized = normalizeCommandPositionals(COMMAND_SPECS, parsed)
  validateCommandAndFlags(COMMAND_SPECS, normalized)
  return normalized
}

describe('beads CLI parsing and repo selector resolution', () => {
  it('parses positional args and repeatable flags via COMMAND_SPECS', () => {
    const createParsed = parseBeadsCommand([
      'beads',
      'create',
      'Add CLI support',
      '--type',
      'feature',
      '--priority',
      '1',
      '--label',
      'cli',
      '--label',
      'beads',
      '--blocked-by',
      'bd-100',
      '--json'
    ])
    expect(createParsed.commandPath.join(' ')).toBe('beads create')
    expect(createParsed.flags.get('title')).toBe('Add CLI support')
    expect(createParsed.flags.get('label')).toBe(`cli${REPEATED_FLAG_SEPARATOR}beads`)
    expect(createParsed.flags.get('blocked-by')).toBe('bd-100')

    const depParsed = parseBeadsCommand(['beads', 'dep', 'add', 'bd-2', 'bd-1', '--type', 'blocks'])
    expect(depParsed.commandPath.join(' ')).toBe('beads dep add')
    expect(depParsed.flags.get('issue-id')).toBe('bd-2')
    expect(depParsed.flags.get('depends-on-id')).toBe('bd-1')
    expect(depParsed.flags.get('type')).toBe('blocks')

    const commentParsed = parseBeadsCommand(['beads', 'comment', 'bd-2', 'Looks good'])
    expect(commentParsed.commandPath.join(' ')).toBe('beads comment')
    expect(commentParsed.flags.get('id')).toBe('bd-2')
    expect(commentParsed.flags.get('text')).toBe('Looks good')
  })

  it('matches repo selectors by id:, name:, path:, and bare values', () => {
    expect(matchBeadsRepoSelector('id:repo_1', SAMPLE_REPOS)?.repoId).toBe('repo_1')
    expect(matchBeadsRepoSelector('name:ORCA', SAMPLE_REPOS)?.repoId).toBe('repo_1')
    expect(matchBeadsRepoSelector('path:/Users/test/Projects/docs/', SAMPLE_REPOS)?.repoId).toBe(
      'repo_2'
    )
    expect(matchBeadsRepoSelector('docs', SAMPLE_REPOS)?.repoId).toBe('repo_2')
    expect(matchBeadsRepoSelector('missing', SAMPLE_REPOS)).toBeNull()
  })

  it('defaults to cwd when neither --repo nor --path is supplied', async () => {
    const call = vi.fn()
    const target = await resolveBeadsTarget(new Map(), '/tmp/project', {
      isRemote: false,
      call
    })
    expect(target).toEqual({ repoPath: '/tmp/project' })
    expect(call).not.toHaveBeenCalled()
  })
})

describe('beads CLI RPC dispatch', () => {
  it('dispatches ready, create, and dep add with expected RPC params', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const calls: { method: string; params: unknown }[] = []
    const clientCall = async (method: string, params?: unknown) => {
      calls.push({ method, params })
      if (method === 'beads.repos') {
        return { ok: true as const, result: { repos: SAMPLE_REPOS } }
      }
      if (method === 'beads.ready') {
        return {
          ok: true as const,
          result: {
            items: [SAMPLE_BEAD],
            status: {
              available: true,
              version: '1.3.4',
              initialized: true,
              prefix: 'bd',
              databasePath: null,
              repoPath: '/Users/test/Projects/orca',
              summary: null
            }
          }
        }
      }
      if (method === 'beads.create') {
        return { ok: true as const, result: { bead: SAMPLE_BEAD } }
      }
      return {
        ok: true as const,
        result: { issueId: 'bd-2', dependsOnId: 'bd-1', status: 'added', type: 'blocks' }
      }
    }

    try {
      await BEADS_HANDLERS['beads ready']!(
        makeContext({ repo: 'name:orca', priority: 'P1', limit: '5' }, clientCall)
      )
      await BEADS_HANDLERS['beads create']!(
        makeContext(
          {
            title: 'Fix login redirect',
            type: 'bug',
            priority: '1',
            label: `auth${REPEATED_FLAG_SEPARATOR}p1`,
            'blocked-by': 'bd-0001'
          },
          clientCall
        )
      )
      await BEADS_HANDLERS['beads dep add']!(
        makeContext({ 'issue-id': 'bd-2', 'depends-on-id': 'bd-1', type: 'blocks' }, clientCall)
      )

      expect(calls).toEqual([
        { method: 'beads.repos', params: undefined },
        {
          method: 'beads.ready',
          params: {
            repoId: 'repo_1',
            repoPath: '/Users/test/Projects/orca',
            type: undefined,
            priority: 1,
            assignee: undefined,
            label: undefined,
            limit: 5
          }
        },
        {
          method: 'beads.create',
          params: {
            repoPath: '/Users/test/Projects/orca',
            title: 'Fix login redirect',
            type: 'bug',
            priority: 1,
            assignee: undefined,
            labels: ['auth', 'p1'],
            parent: undefined,
            blockedBy: ['bd-0001']
          }
        },
        {
          method: 'beads.depAdd',
          params: {
            repoPath: '/Users/test/Projects/orca',
            issueId: 'bd-2',
            dependsOnId: 'bd-1',
            type: 'blocks'
          }
        }
      ])
    } finally {
      logSpy.mockRestore()
    }
  })

  it('composes a self-contained worker spec for start-worker', () => {
    const spec = composeBeadWorkerSpec(
      { ...SAMPLE_BEAD, status: 'in_progress' },
      { repoId: 'repo_1', repoPath: '/Users/test/Projects/orca', repoName: 'orca' },
      'Add regression coverage for encoded slashes.'
    )
    expect(spec).toContain('# Bead bd-a1b2: Fix login redirect')
    expect(spec).toContain('P1 High')
    expect(spec).toContain('Check auth middleware first.')
    expect(spec).toContain('bd-0001 [open] (blocks): Normalize callback URL')
    expect(spec).toContain('bd-0002 [open] (blocks): Ship OAuth v2')
    expect(spec).toContain('Reproduced on Safari.')
    expect(spec).toContain('Add regression coverage for encoded slashes.')
    expect(spec).toContain('orca beads close bd-a1b2 --repo id:repo_1')
  })

  it('claims an open bead to in_progress and starts a worker via orchestration.workerStart', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const calls: { method: string; params: unknown }[] = []
    const inProgressBead: BeadDetail = { ...SAMPLE_BEAD, status: 'in_progress' }

    const clientCall = async (method: string, params?: unknown) => {
      calls.push({ method, params })
      if (method === 'beads.show') {
        return { ok: true as const, result: { bead: SAMPLE_BEAD } }
      }
      if (method === 'beads.update') {
        return { ok: true as const, result: { bead: inProgressBead } }
      }
      if (method === 'orchestration.workerStart') {
        return {
          ok: true as const,
          result: {
            state: 'ready',
            dispatchId: 'ctx_abc123',
            taskId: 'task_abc123',
            runId: 'run_abc123'
          }
        }
      }
      return { ok: true as const, result: {} }
    }

    try {
      await BEADS_HANDLERS['beads start-worker']!(
        makeContext(
          {
            id: 'bd-a1b2',
            agent: 'codex',
            worktree: 'current',
            item: '42',
            from: 'orca_session_id:coord_1',
            spec: 'Focus on Safari.'
          },
          clientCall
        )
      )

      expect(calls.map((c) => c.method)).toEqual([
        'beads.show',
        'beads.update',
        'orchestration.workerStart'
      ])
      expect(calls[1]?.params).toEqual({
        repoPath: '/Users/test/Projects/orca',
        id: 'bd-a1b2',
        status: 'in_progress'
      })
      expect(calls[2]?.params).toEqual(
        expect.objectContaining({
          taskTitle: 'bd-a1b2: Fix login redirect',
          origin: 'bot-item:42',
          agent: 'codex',
          worktree: 'current',
          from: 'orca_session_id:coord_1',
          spec: expect.stringContaining('Focus on Safari.')
        })
      )
    } finally {
      logSpy.mockRestore()
    }
  })
})
