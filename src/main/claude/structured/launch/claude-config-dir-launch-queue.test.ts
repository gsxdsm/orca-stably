import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ClaudeConfigDirLaunchQueue,
  resolveClaudeLaunchConfigDirKey
} from './claude-config-dir-launch-queue'

afterEach(() => {
  vi.useRealTimers()
})

describe('resolveClaudeLaunchConfigDirKey', () => {
  it('defaults to ~/.claude when CLAUDE_CONFIG_DIR is unset and normalizes equivalent paths', () => {
    const defaultDir = resolve(join(homedir(), '.claude'))
    expect(resolveClaudeLaunchConfigDirKey({}, undefined, 'darwin')).toBe(defaultDir)
    expect(
      resolveClaudeLaunchConfigDirKey({ CLAUDE_CONFIG_DIR: `${defaultDir}/` }, undefined, 'darwin')
    ).toBe(defaultDir)
    expect(
      resolveClaudeLaunchConfigDirKey(
        { CLAUDE_CONFIG_DIR: '/tmp/omlx-claude-config/' },
        '/tmp/other',
        'darwin'
      )
    ).toBe(resolve('/tmp/omlx-claude-config'))
  })

  it('normalizes CLAUDE_CONFIG_DIR case-insensitively on win32', () => {
    const upper = resolveClaudeLaunchConfigDirKey(
      { claude_config_dir: '/Users/Dev/Custom-Claude' },
      undefined,
      'win32'
    )
    const lower = resolveClaudeLaunchConfigDirKey(
      { CLAUDE_CONFIG_DIR: '/users/dev/custom-claude' },
      undefined,
      'win32'
    )
    expect(upper).toBe(lower)
  })
})

describe('ClaudeConfigDirLaunchQueue', () => {
  it('serializes concurrent launches targeting the same config dir through settle while allowing different dirs in parallel', async () => {
    vi.useFakeTimers()
    const queue = new ClaudeConfigDirLaunchQueue({ settleMs: 1_500, lockTimeoutMs: 10_000 })
    const events: string[] = []

    const firstLease = await queue.acquire('/homes/shared')
    events.push('shared-1:acquired')

    const secondPromise = queue.acquire('/homes/shared').then((lease) => {
      events.push('shared-2:acquired')
      return lease
    })

    const otherLease = await queue.acquire('/homes/other')
    events.push('other:acquired')
    otherLease.release()

    // Flush microtasks; shared-2 must still be waiting on shared-1.
    await Promise.resolve()
    expect(events).toEqual(['shared-1:acquired', 'other:acquired'])

    // Even after spawn finishes, shared-2 waits for the settle window.
    firstLease.releaseAfterSettle()
    await vi.advanceTimersByTimeAsync(1_499)
    expect(events).toEqual(['shared-1:acquired', 'other:acquired'])

    await vi.advanceTimersByTimeAsync(1)
    const secondLease = await secondPromise
    expect(events).toEqual(['shared-1:acquired', 'other:acquired', 'shared-2:acquired'])
    secondLease.release()
  })

  it('releases the settle window early when an init or exit signal settles', async () => {
    vi.useFakeTimers()
    const queue = new ClaudeConfigDirLaunchQueue({ settleMs: 1_500, lockTimeoutMs: 10_000 })
    let resolveInit!: () => void
    const initPromise = new Promise<void>((resolveInitFn) => {
      resolveInit = resolveInitFn
    })

    const firstLease = await queue.acquire('/homes/a')
    firstLease.releaseAfterSettle([initPromise])

    let secondAcquired = false
    const secondPromise = queue.acquire('/homes/a').then((lease) => {
      secondAcquired = true
      return lease
    })

    await Promise.resolve()
    expect(secondAcquired).toBe(false)

    resolveInit()
    const secondLease = await secondPromise
    expect(secondAcquired).toBe(true)
    secondLease.release()
  })

  it('releases cleanly on failure and on bounded lock timeout so hung spawns never deadlock', async () => {
    vi.useFakeTimers()
    const queue = new ClaudeConfigDirLaunchQueue({ settleMs: 1_500, lockTimeoutMs: 5_000 })

    // Failed spawn releases immediately.
    const failedLease = await queue.acquire('/homes/a')
    const afterFailurePromise = queue.acquire('/homes/a')
    failedLease.release()
    const hungLease = await afterFailurePromise

    // Hung spawn never calls release(); bounded timeout unblocks the next launch.
    let unblocked = false
    const afterHungPromise = queue.acquire('/homes/a').then((lease) => {
      unblocked = true
      return lease
    })

    await vi.advanceTimersByTimeAsync(4_999)
    expect(unblocked).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    const recoveredLease = await afterHungPromise
    expect(unblocked).toBe(true)
    // Calling release() late on the timed-out lease is a safe no-op.
    hungLease.release()
    recoveredLease.release()
  })
})
