import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { resolveBdBinary } from './bd-binary'
import type { BeadsError } from './bd-runner'
import {
  normalizeBeadDetail,
  normalizeBeadStatusSummary,
  normalizeBeadSummary
} from './beads-json-normalizer'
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
} from './beads-service'

const execFileAsync = promisify(execFile)

describe('beads-json-normalizer', () => {
  it('normalizes sparse raw bead payloads defensively', () => {
    const summary = normalizeBeadSummary({
      id: 'demo-1',
      title: 'Sparse item',
      priority: 'P1',
      issue_type: 'bug',
      labels: null,
      assignee: '  '
    })
    expect(summary).toMatchObject({
      id: 'demo-1',
      title: 'Sparse item',
      description: '',
      status: 'open',
      priority: 1,
      issueType: 'bug',
      assignee: null,
      labels: [],
      dependencyCount: 0,
      dependentCount: 0,
      commentCount: 0
    })

    const detail = normalizeBeadDetail({
      id: 'demo-2',
      title: 'With deps',
      dependencies: [
        { id: 'demo-1', title: 'Blocker', status: 'open', priority: 0, dependency_type: 'blocks' }
      ],
      comments: [
        {
          id: 42,
          issue_id: 'demo-2',
          author: 'alice',
          text: 'Note',
          created_at: '2026-01-01T00:00:00Z'
        }
      ]
    })
    expect(detail.dependencies).toHaveLength(1)
    expect(detail.dependencyCount).toBe(1)
    expect(detail.comments).toEqual([
      {
        id: '42',
        issueId: 'demo-2',
        author: 'alice',
        text: 'Note',
        createdAt: '2026-01-01T00:00:00Z'
      }
    ])

    expect(
      normalizeBeadStatusSummary({
        summary: {
          total_issues: 5,
          open_issues: 2,
          in_progress_issues: 1,
          blocked_issues: 1,
          deferred_issues: 0,
          closed_issues: 1,
          ready_issues: 1
        }
      })
    ).toEqual({
      total: 5,
      open: 2,
      inProgress: 1,
      blocked: 1,
      deferred: 0,
      closed: 1,
      ready: 1
    })
  })
})

describe('beads-service integration', () => {
  let repoDir = ''
  let hasBd = false

  beforeAll(async () => {
    hasBd = (await resolveBdBinary()) !== null
    repoDir = await mkdtemp(join(tmpdir(), 'orca-beads-test-'))
    await execFileAsync('git', ['init', '-q'], { cwd: repoDir })
    await execFileAsync('git', ['config', 'user.email', 'test@orca.local'], { cwd: repoDir })
    await execFileAsync('git', ['config', 'user.name', 'Orca Test'], { cwd: repoDir })
  })

  afterAll(async () => {
    if (repoDir) {
      await rm(repoDir, { recursive: true, force: true })
    }
  })

  it(
    'exercises full beads lifecycle in a real temp git repo',
    async () => {
      if (!hasBd) {
        return
      }

      // 1. Uninitialized status and repo listing
      const uninitStatus = await getStatus(repoDir)
      expect(uninitStatus.available).toBe(true)
      expect(uninitStatus.initialized).toBe(false)
      expect(uninitStatus.version).toBeTruthy()

      const reposBefore = await listRepos([
        { id: 'repo-1', displayName: 'Temp Repo', path: repoDir, kind: 'git' }
      ])
      expect(reposBefore).toEqual([
        { repoId: 'repo-1', name: 'Temp Repo', path: repoDir, isFolder: false, hasBeads: false }
      ])

      // 2. Stealth init
      const initStatus = await initStealth(repoDir, { stealth: true, prefix: 'testb' })
      expect(initStatus.available).toBe(true)
      expect(initStatus.initialized).toBe(true)
      expect(initStatus.prefix).toBe('testb')
      expect(initStatus.summary).not.toBeNull()

      const reposAfter = await listRepos([
        { id: 'repo-1', displayName: 'Temp Repo', path: repoDir, kind: 'folder' }
      ])
      expect(reposAfter[0]).toMatchObject({ isFolder: true, hasBeads: true })

      // 3. Create epic, blocker task, and blocked child task
      const epic = await createBead(repoDir, {
        title: 'Auth overhaul',
        type: 'epic',
        priority: 1,
        description: 'Top-level auth epic',
        labels: ['security']
      })
      expect(epic.id).toContain('testb-')
      expect(epic.issueType).toBe('epic')
      expect(epic.priority).toBe(1)

      const blocker = await createBead(repoDir, {
        title: 'Add token verifier',
        type: 'feature',
        priority: 0,
        assignee: 'alice',
        labels: ['backend', 'auth'],
        parent: epic.id
      })
      expect(blocker.priority).toBe(0)
      expect(blocker.assignee).toBe('alice')

      const blocked = await createBead(repoDir, {
        title: 'Wire login UI',
        type: 'task',
        priority: 2,
        description: 'Depends on token verifier',
        parent: epic.id,
        blockedBy: [blocker.id]
      })
      expect(
        blocked.dependencies.some((dep) => dep.id === blocker.id && dep.dependencyType === 'blocks')
      ).toBe(true)

      // 4. Ready vs list + search
      const readyResult = await listReady(repoDir)
      const readyIds = readyResult.items.map((item) => item.id)
      expect(readyIds).toContain(blocker.id)
      expect(readyIds).not.toContain(blocked.id)

      const searchResult = await listBeads(repoDir, { status: 'all', search: 'token verifier' })
      expect(searchResult.items.map((item) => item.id)).toEqual(
        expect.arrayContaining([blocker.id, blocked.id])
      )

      // 5. Update bead fields & labels
      const updated = await updateBead(repoDir, {
        id: blocker.id,
        title: 'Add JWT token verifier',
        description: 'Updated description',
        notes: 'Remember key rotation',
        status: 'in_progress',
        priority: 1,
        assignee: 'bob',
        addLabels: ['urgent'],
        removeLabels: ['backend']
      })
      expect(updated.title).toBe('Add JWT token verifier')
      expect(updated.description).toBe('Updated description')
      expect(updated.notes).toBe('Remember key rotation')
      expect(updated.status).toBe('in_progress')
      expect(updated.priority).toBe(1)
      expect(updated.assignee).toBe('bob')
      expect(updated.labels).toContain('urgent')
      expect(updated.labels).not.toContain('backend')

      // 6. Comments (including text starting with --)
      const comment = await addComment(repoDir, blocker.id, '--not-a-flag comment body')
      expect(comment.text).toBe('--not-a-flag comment body')

      // 7. Show with comments, dependents, and history
      const detailed = await showBead(repoDir, blocker.id, true)
      expect(detailed.comments.some((c) => c.text === '--not-a-flag comment body')).toBe(true)
      expect(detailed.dependents.some((dep) => dep.id === blocked.id)).toBe(true)
      expect(Array.isArray(detailed.history)).toBe(true)
      expect((detailed.history ?? []).length).toBeGreaterThan(0)

      // 8. Add & remove dependency explicitly
      const extra = await createBead(repoDir, { title: 'Extra task', type: 'chore', priority: 3 })
      const depAdded = await addDependency(repoDir, extra.id, blocker.id, 'related')
      expect(depAdded.status).toBe('added')
      const depRemoved = await removeDependency(repoDir, extra.id, blocker.id)
      expect(depRemoved.status).toBe('removed')

      // 9. Close and reopen
      const closed = await closeBead(repoDir, extra.id, 'Done in test')
      expect(closed.status).toBe('closed')
      expect(closed.closeReason).toBe('Done in test')

      const closedList = await listBeads(repoDir, { status: 'closed' })
      expect(closedList.items.map((item) => item.id)).toContain(extra.id)

      const reopened = await reopenBead(repoDir, extra.id, 'Need follow-up')
      expect(reopened.status).toBe('open')

      // 10. Flag-injection guard: title starting with -- is stored literally; ID starting with - is rejected
      const dashTitle = '--help --status=closed'
      const dashBead = await createBead(repoDir, { title: dashTitle })
      expect(dashBead.title).toBe(dashTitle)
      expect(dashBead.status).toBe('open')

      await expect(showBead(repoDir, '--help')).rejects.toMatchObject({
        name: 'BeadsError',
        code: 'invalid_argument'
      } satisfies Partial<BeadsError>)
    },
    /* real bd CLI + embedded Dolt init migrations need >5s */ 60_000
  )
})
