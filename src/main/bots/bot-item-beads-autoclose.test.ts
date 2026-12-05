import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createBead, initStealth, showBead } from '../beads/beads-service'
import {
  parseItemLink,
  parseWritableItemLink
} from '../runtime/rpc/methods/bots-items-write-support'
import { autoCloseLinkedBeads } from './bot-item-beads-autoclose'

function hasBdCli(): boolean {
  try {
    execFileSync('bd', ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

describe('bot item bead link parsing', () => {
  it('parses bead:<id> and bead:<repo>::<id> links', () => {
    expect(parseItemLink('bead:bd-1234')).toEqual({ kind: 'bead', ref: 'bd-1234' })
    expect(parseItemLink('bead:repo_1::bd-1234')).toEqual({
      kind: 'bead',
      ref: 'repo_1::bd-1234'
    })
    expect(parseWritableItemLink('bead:/tmp/repo::bd-1234', 7)).toEqual({
      kind: 'bead',
      ref: '/tmp/repo::bd-1234'
    })
    expect(() => parseItemLink('bead:')).toThrow(/bead link/i)
    expect(() => parseItemLink('bead:repo_1::')).toThrow(/bead link/i)
  })
})

describe.skipIf(!hasBdCli())('autoCloseLinkedBeads integration with real bd', () => {
  let repoDir = ''

  beforeAll(async () => {
    repoDir = mkdtempSync(join(tmpdir(), 'orca-beads-autoclose-'))
    execFileSync('git', ['init', '-q'], { cwd: repoDir })
    await initStealth(repoDir, { stealth: true, prefix: 'test' })
    // ast-grep-ignore: test-timeout-needs-reason -- real bd init --stealth runs embedded Dolt migrations
  }, 30_000)

  afterAll(() => {
    if (repoDir) {
      rmSync(repoDir, { recursive: true, force: true })
    }
  })

  it('auto-closes open beads linked by repoId, repoPath, or bare id and skips already-closed beads', async () => {
    const beadByRepoId = await createBead(repoDir, { title: 'Linked by repoId' })
    const beadByBareId = await createBead(repoDir, { title: 'Linked by bare id' })
    const repos = [{ id: 'repo_temp', path: repoDir, connectionId: null }]

    const first = await autoCloseLinkedBeads({
      links: [
        { kind: 'bead', ref: `repo_temp::${beadByRepoId.id}` },
        { kind: 'bead', ref: beadByBareId.id },
        { kind: 'file', ref: 'README.md' }
      ],
      itemNumber: 15,
      closeNote: 'Shipped and verified',
      repos
    })

    expect(first.errors).toEqual([])
    expect(first.closed).toEqual([beadByRepoId.id, beadByBareId.id])

    const closed1 = await showBead(repoDir, beadByRepoId.id)
    const closed2 = await showBead(repoDir, beadByBareId.id)
    expect(closed1.status).toBe('closed')
    expect(closed1.closeReason).toContain('Closed with Orca bot item #15: Shipped and verified')
    expect(closed2.status).toBe('closed')

    const second = await autoCloseLinkedBeads({
      links: [
        { kind: 'bead', ref: `${repoDir}::${beadByRepoId.id}` },
        { kind: 'bead', ref: 'test-doesnotexist' }
      ],
      itemNumber: 15,
      repos
    })

    expect(second.closed).toEqual([])
    expect(second.skipped).toContain(beadByRepoId.id)
    expect(second.skipped).toContain('test-doesnotexist')
    // ast-grep-ignore: test-timeout-needs-reason -- real bd CLI invocations against embedded Dolt store
  }, 30_000)
})
