import { runProcess } from '@orca/process-host'
import { clearBdBinaryCache, resolveBdBinary } from './bd-binary'

const DEFAULT_TIMEOUT_MS = 30_000
const MAX_BD_OUTPUT_BYTES = 16 * 1024 * 1024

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
      const parsed: unknown = JSON.parse(trimmed)
      if (!parsed || typeof parsed !== 'object') {
        return null
      }
      if ('message' in parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim()
      }
      if ('error' in parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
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

  let result: Awaited<ReturnType<typeof runProcess>>
  try {
    result = await runProcess({
      program: binary,
      args: [...args],
      cwd,
      timeoutMs,
      maxOutputBytes: MAX_BD_OUTPUT_BYTES
    })
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : null
    if (code === 'ENOENT') {
      clearBdBinaryCache()
      throw new BeadsError(
        'bd_not_found',
        'Beads CLI (`bd`) was not found on PATH. Install `bd` to use Beads Manager.'
      )
    }
    throw new BeadsError(
      'bd_command_failed',
      error instanceof Error ? error.message : String(error)
    )
  }

  const { stdout, stderr } = result
  if (result.timedOut) {
    throw new BeadsError('bd_command_failed', `bd command timed out after ${timeoutMs}ms`, {
      stderr
    })
  }

  const exitCode = result.code ?? 1
  if (exitCode !== 0) {
    if (isNotInitializedOutput(stdout, stderr)) {
      throw new BeadsError(
        'beads_not_initialized',
        'Beads is not initialized in this repository.',
        {
          exitCode,
          stderr
        }
      )
    }
    throw new BeadsError('bd_command_failed', extractCleanErrorMessage(stdout, stderr, exitCode), {
      exitCode,
      stderr
    })
  }

  return { stdout, stderr, exitCode }
}

export function parseBdJsonOutput<T>(stdout: string): T {
  const trimmed = stdout.trim()
  if (!trimmed) {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: callers normalize parsed unknown/null bd output
    return null as T
  }

  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: callers validate and normalize parsed JSON payload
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
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: callers validate and normalize parsed JSON payload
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
