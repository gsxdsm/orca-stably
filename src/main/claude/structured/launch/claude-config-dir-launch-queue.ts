import { resolve } from 'node:path'
import { readEnvironmentVariable } from '../../../../shared/shell/launch/environment-overlay'
import { defaultClaudeConfigDir } from './claude-config-dir-pin'

/** Max time a single Claude spawn+settle may hold its config-dir launch lock before auto-releasing. */
export const CLAUDE_CONFIG_DIR_LAUNCH_LOCK_TIMEOUT_MS = 10_000

/** Post-spawn window held for Claude to write its session file before allowing the next launch. */
export const CLAUDE_CONFIG_DIR_LAUNCH_SETTLE_MS = 1_500

export function resolveClaudeLaunchConfigDirKey(
  env: Readonly<Record<string, string>> | undefined,
  claudeConfigDir?: string | null,
  platform: NodeJS.Platform = process.platform
): string {
  const fromEnv = env ? readEnvironmentVariable(env, 'CLAUDE_CONFIG_DIR', platform)?.trim() : ''
  const raw = fromEnv || claudeConfigDir?.trim() || defaultClaudeConfigDir(env, platform)
  const normalized = resolve(raw)
  return platform === 'win32' ? normalized.toLowerCase() : normalized
}

export type ClaudeConfigDirLaunchLease = {
  /** Immediately release the lock (idempotent). */
  release: () => void
  /** Release once any startup signal settles or `settleMs` elapses (idempotent). */
  releaseAfterSettle: (signals?: readonly (Promise<unknown> | undefined)[]) => void
}

export type ClaudeConfigDirLaunchQueueOptions = {
  settleMs?: number
  lockTimeoutMs?: number
}

/** Per-CLAUDE_CONFIG_DIR FIFO mutex preventing concurrent Claude CLI session-file registration races. */
export class ClaudeConfigDirLaunchQueue {
  private readonly tails = new Map<string, Promise<void>>()
  private readonly settleMs: number
  private readonly lockTimeoutMs: number

  constructor(options: ClaudeConfigDirLaunchQueueOptions = {}) {
    this.settleMs = options.settleMs ?? CLAUDE_CONFIG_DIR_LAUNCH_SETTLE_MS
    this.lockTimeoutMs = options.lockTimeoutMs ?? CLAUDE_CONFIG_DIR_LAUNCH_LOCK_TIMEOUT_MS
  }

  async acquire(configDirKey: string): Promise<ClaudeConfigDirLaunchLease> {
    const previous = this.tails.get(configDirKey) ?? Promise.resolve()
    let releaseGate!: () => void
    const current = new Promise<void>((resolveGate) => {
      releaseGate = resolveGate
    })
    const tail = previous.then(() => current)
    this.tails.set(configDirKey, tail)

    await previous

    let released = false
    let safetyTimer: ReturnType<typeof setTimeout> | undefined
    let settleTimer: ReturnType<typeof setTimeout> | undefined

    const release = (): void => {
      if (released) {
        return
      }
      released = true
      if (safetyTimer !== undefined) {
        clearTimeout(safetyTimer)
        safetyTimer = undefined
      }
      if (settleTimer !== undefined) {
        clearTimeout(settleTimer)
        settleTimer = undefined
      }
      releaseGate()
      if (this.tails.get(configDirKey) === tail) {
        this.tails.delete(configDirKey)
      }
    }

    if (this.lockTimeoutMs > 0 && Number.isFinite(this.lockTimeoutMs)) {
      safetyTimer = setTimeout(release, this.lockTimeoutMs)
      safetyTimer.unref?.()
    }

    const releaseAfterSettle = (signals: readonly (Promise<unknown> | undefined)[] = []): void => {
      if (released) {
        return
      }
      if (this.settleMs <= 0) {
        release()
        return
      }
      settleTimer = setTimeout(release, this.settleMs)
      settleTimer.unref?.()
      for (const signal of signals) {
        if (!signal) {
          continue
        }
        void signal.then(release, release)
      }
    }

    return { release, releaseAfterSettle }
  }
}

export const defaultClaudeConfigDirLaunchQueue = new ClaudeConfigDirLaunchQueue()

/** Acquire a per-config-dir launch lease around spawn, releasing on error or after startup settle. */
export async function withClaudeConfigDirLaunchLock<T>(
  queue: ClaudeConfigDirLaunchQueue,
  configDirKey: string,
  run: () => Promise<{
    result: T
    immediateRelease: boolean
    settleSignals?: readonly (Promise<unknown> | undefined)[]
  }>
): Promise<T> {
  const lease = await queue.acquire(configDirKey)
  let handedOff = false
  try {
    const { result, immediateRelease, settleSignals } = await run()
    if (immediateRelease) {
      lease.release()
    } else {
      lease.releaseAfterSettle(settleSignals)
    }
    handedOff = true
    return result
  } finally {
    if (!handedOff) {
      lease.release()
    }
  }
}
