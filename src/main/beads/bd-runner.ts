import { spawn } from 'node:child_process'
import { clearBdBinaryCache, resolveBdBinary } from './bd-binary'

const DEFAULT_TIMEOUT_MS = 30_000
const KILL_GRACE_MS = 2_000

export type BeadsErrorCode =
  | 'bd_not_found'
  | 'beads_not_initialized'
  | 'bd_command_failed'
  | 'invalid_argument'

export class BeadsError extends Error {
  readonly code: BeadsErrorCode
  readonly exitCode?: number
  readonly stderr?: string

  constructor(
    code: BeadsErrorCode,
    message: string,
    options?: { exitCode?: number; stderr?: string }
  ) {
    super(message)
    this.name = 'BeadsError'
    this.code = code
    this.exitCode = options?.exitCode
    this.stderr = options?.stderr
  }
}

export type RunBdOptions = {
  timeoutMs?: number
}

export type RunBdResult = {
  stdout: string
  stderr: string
  exitCode: number
}

function isNotInitializedOutput(stdout: string, stderr: string): boolean {
  const combined = `${stdout}\n${stderr}`
  return (
    combined.includes('no_beads_directory') ||
    /no \.beads directory/i.test(combined) ||
    /not a beads repository/i.test(combined)
  )
}

function extractCleanErrorMessage(stdout: string, stderr: string, exitCode: number): string {
  const tryJsonError = (raw: string): string | null => {
    const trimmed = raw.trim()
    if (!trimmed.startsWith('{')) {
      return null
    }
    try {
      const parsed = JSON.parse(trimmed) as { message?: unknown; error?: unknown }
      if (typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim()
      }
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error.trim()
      }
    } catch {
      return null
    }
    return null
  }

  const fromStdout = tryJsonError(stdout)
  if (fromStdout) {
    return fromStdout
  }

  const stderrLines = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('NOTE:') && !line.startsWith('warning:'))

  if (stderrLines.length > 0) {
    const jsonErr = tryJsonError(stderrLines.join('\n'))
    return jsonErr ?? stderrLines[0]
  }

  const trimmedStdout = stdout.trim()
  if (trimmedStdout) {
    return trimmedStdout.split(/\r?\n/)[0]
  }

  return `bd exited with code ${exitCode}`
}

export async function runBdCommand(
  cwd: string,
  args: readonly string[],
  options?: RunBdOptions
): Promise<RunBdResult> {
  const binary = await resolveBdBinary()
  if (!binary) {
    throw new BeadsError(
      'bd_not_found',
      'Beads CLI (`bd`) was not found on PATH. Install `bd` to use Beads Manager.'
    )
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS

  return new Promise<RunBdResult>((resolve, reject) => {
    const child = spawn(binary, [...args], {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })

    let stdout = ''
    let stderr = ''
    let settled = false
    let timedOut = false
    let killTimer: ReturnType<typeof setTimeout> | null = null

    const cleanup = (): void => {
      clearTimeout(timeoutTimer)
      if (killTimer) {
        clearTimeout(killTimer)
        killTimer = null
      }
    }

    const timeoutTimer = setTimeout(() => {
      timedOut = true
      child.kill('SIGTERM')
      killTimer = setTimeout(() => {
        child.kill('SIGKILL')
      }, KILL_GRACE_MS)
    }, timeoutMs)

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })

    child.on('error', (err: NodeJS.ErrnoException) => {
      if (settled) {
        return
      }
      settled = true
      cleanup()
      if (err.code === 'ENOENT') {
        clearBdBinaryCache()
        reject(
          new BeadsError(
            'bd_not_found',
            'Beads CLI (`bd`) was not found on PATH. Install `bd` to use Beads Manager.'
          )
        )
        return
      }
      reject(new BeadsError('bd_command_failed', err.message, { stderr }))
    })

    child.on('close', (code) => {
      if (settled) {
        return
      }
      settled = true
      cleanup()

      if (timedOut) {
        reject(
          new BeadsError('bd_command_failed', `bd command timed out after ${timeoutMs}ms`, {
            stderr
          })
        )
        return
      }

      const exitCode = code ?? 1
      if (exitCode !== 0) {
        if (isNotInitializedOutput(stdout, stderr)) {
          reject(
            new BeadsError(
              'beads_not_initialized',
              'Beads is not initialized in this repository.',
              { exitCode, stderr }
            )
          )
          return
        }
        reject(
          new BeadsError('bd_command_failed', extractCleanErrorMessage(stdout, stderr, exitCode), {
            exitCode,
            stderr
          })
        )
        return
      }

      resolve({ stdout, stderr, exitCode })
    })
  })
}

export function parseBdJsonOutput<T>(stdout: string): T {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return null as T
  }

  try {
    return JSON.parse(trimmed) as T
  } catch {
    // Some bd subcommands can emit a leading status line before the JSON payload.
    const firstObject = trimmed.indexOf('{')
    const firstArray = trimmed.indexOf('[')
    const start =
      firstObject !== -1 && firstArray !== -1
        ? Math.min(firstObject, firstArray)
        : Math.max(firstObject, firstArray)
    if (start > 0) {
      try {
        return JSON.parse(trimmed.slice(start)) as T
      } catch {
        // Fall through to structured error below.
      }
    }
    throw new BeadsError('bd_command_failed', 'Failed to parse JSON output from bd.')
  }
}

export async function runBdJson<T>(
  cwd: string,
  args: readonly string[],
  options?: RunBdOptions
): Promise<T> {
  const { stdout } = await runBdCommand(cwd, args, options)
  return parseBdJsonOutput<T>(stdout)
}
