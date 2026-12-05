import { spawn } from 'node:child_process'
import { access, constants } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'

const CACHE_TTL_MS = 60_000
const VERSION_TIMEOUT_MS = 5_000

type CachedBinary = {
  path: string | null
  checkedAt: number
}

let cachedBinary: CachedBinary | null = null

export function clearBdBinaryCache(): void {
  cachedBinary = null
}

async function isExecutable(filePath: string): Promise<boolean> {
  try {
    const mode = process.platform === 'win32' ? constants.F_OK : constants.X_OK
    await access(filePath, mode)
    return true
  } catch {
    return false
  }
}

function getCandidatePaths(): string[] {
  const candidates: string[] = []
  const envBin = process.env.BEADS_BIN?.trim()
  if (envBin) {
    candidates.push(envBin)
  }

  const exeNames = process.platform === 'win32' ? ['bd.exe', 'bd.cmd', 'bd'] : ['bd']
  const pathEnv = process.env.PATH ?? ''
  const pathDirs = pathEnv
    .split(delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean)

  const home = homedir()
  const fallbackDirs =
    process.platform === 'win32'
      ? [join(home, '.local', 'bin'), join(home, 'go', 'bin')]
      : [
          '/opt/homebrew/bin',
          '/usr/local/bin',
          join(home, '.local', 'bin'),
          join(home, 'go', 'bin')
        ]

  const seen = new Set<string>(candidates)
  for (const dir of [...pathDirs, ...fallbackDirs]) {
    for (const exeName of exeNames) {
      const fullPath = join(dir, exeName)
      if (!seen.has(fullPath)) {
        seen.add(fullPath)
        candidates.push(fullPath)
      }
    }
  }
  return candidates
}

export async function resolveBdBinary(): Promise<string | null> {
  const now = Date.now()
  if (cachedBinary && now - cachedBinary.checkedAt < CACHE_TTL_MS) {
    if (cachedBinary.path === null || (await isExecutable(cachedBinary.path))) {
      return cachedBinary.path
    }
  }

  for (const candidate of getCandidatePaths()) {
    if (await isExecutable(candidate)) {
      cachedBinary = { path: candidate, checkedAt: now }
      return candidate
    }
  }

  cachedBinary = { path: null, checkedAt: now }
  return null
}

export async function getBdVersion(): Promise<string | null> {
  const binary = await resolveBdBinary()
  if (!binary) {
    return null
  }

  return new Promise<string | null>((resolve) => {
    const child = spawn(binary, ['--version'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })

    let stdout = ''
    let settled = false
    const finish = (value: string | null): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      resolve(value)
    }

    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      finish(null)
    }, VERSION_TIMEOUT_MS)

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8')
    })

    child.on('error', () => {
      clearBdBinaryCache()
      finish(null)
    })

    child.on('close', (code) => {
      if (code !== 0) {
        finish(null)
        return
      }
      const trimmed = stdout.trim()
      if (!trimmed) {
        finish(null)
        return
      }
      const match = /\bbd version ([^\s(]+)/i.exec(trimmed)
      finish(match?.[1] ?? trimmed)
    })
  })
}
