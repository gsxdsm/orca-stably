// `orca secret …`: run a command with 1Password values the owner approves in Orca, reveal one with
// its own red-warning card, list the refs bots may ask for, and the `op` shim that maps op onto them.
// These take raw arguments (everything after `--` is the command), so cli-main routes them here.
import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readInjectedBotToken } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { parseSecretRef, SECRET_WAIT_MAX_SECONDS } from '../../shared/secrets/secret-limits'
import type { SecretRefEntry } from '../../shared/secrets/secret-broker-protocol'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  revealSecret,
  runWithSecrets,
  SECRET_DEFAULT_WAIT_SECONDS,
  SecretNotApproved,
  type SecretRunPlan
} from './secret-run'

type Flags = { values: Map<string, string[]>; rest: string[] }

const VALUE_FLAGS = new Set(['ref', 'env', 'why', 'item', 'wait', 'env-file', 'dir'])

function bad(message: string): never {
  throw new RuntimeClientError('invalid_argument', message)
}

/** `--name value` / `--name=value` pairs up to `--`; what follows is the command. */
export function parseSecretFlags(args: readonly string[]): Flags {
  const values = new Map<string, string[]>()
  let index = 0
  for (; index < args.length; index++) {
    const token = args[index]
    if (token === '--') {
      index++
      break
    }
    if (!token.startsWith('--')) {
      break
    }
    const [name, inline] = token.slice(2).split(/=(.*)/s, 2)
    if (!VALUE_FLAGS.has(name)) {
      bad(`Unknown flag --${name}.`)
    }
    const value = inline ?? args[++index]
    if (value === undefined) {
      bad(`--${name} needs a value.`)
    }
    values.set(name, [...(values.get(name) ?? []), value])
  }
  return { values, rest: args.slice(index) }
}

function one(flags: Flags, name: string): string | null {
  const list = flags.values.get(name) ?? []
  if (list.length > 1) {
    bad(`Give --${name} once.`)
  }
  return list[0] ?? null
}

export function parseWait(text: string | null): number {
  if (!text) {
    return SECRET_DEFAULT_WAIT_SECONDS
  }
  const match = /^(\d+)(s|m)?$/.exec(text.trim())
  if (!match) {
    bad('--wait takes seconds or minutes, like 600 or 10m.')
  }
  const seconds = Number(match[1]) * (match[2] === 'm' ? 60 : 1)
  return Math.min(Math.max(seconds, 30), SECRET_WAIT_MAX_SECONDS)
}

function common(flags: Flags, cwd: string): Omit<SecretRunPlan, 'asks' | 'mode' | 'argv'> {
  const why = one(flags, 'why')?.trim()
  if (!why) {
    bad('Say why with --why "…"; your owner reads it on the card.')
  }
  const item = one(flags, 'item')
  return {
    why,
    itemNumber: item ? Number.parseInt(item.replace(/^#/, ''), 10) || null : null,
    waitSeconds: parseWait(one(flags, 'wait')),
    cwd
  }
}

function refsOf(flags: Flags): string[] {
  const refs = flags.values.get('ref') ?? []
  if (refs.length === 0) {
    bad('Name the secret with --ref "op://Orca agents/<item>/<field>".')
  }
  for (const ref of refs) {
    if (!parseSecretRef(ref)) {
      bad(`${ref} is not an op://<vault>/<item>/<field> ref.`)
    }
  }
  return refs
}

export function runPlan(args: readonly string[], cwd: string): SecretRunPlan {
  const flags = parseSecretFlags(args)
  const refs = refsOf(flags)
  const envs = flags.values.get('env') ?? []
  if (envs.length !== refs.length) {
    bad('Give one --env NAME for each --ref, in the same order.')
  }
  if (flags.rest.length === 0) {
    bad('Put the command after --, like: orca secret run --ref … --env NAME --why … -- npm publish')
  }
  return {
    ...common(flags, cwd),
    mode: 'inject',
    asks: refs.map((ref, index) => ({ ref, envName: envs[index] })),
    argv: flags.rest
  }
}

function revealPlan(args: readonly string[], cwd: string): SecretRunPlan {
  const flags = parseSecretFlags(args)
  return {
    ...common(flags, cwd),
    mode: 'reveal',
    asks: refsOf(flags).map((ref) => ({ ref, envName: null })),
    argv: []
  }
}

async function settle(run: () => Promise<number | void>): Promise<void> {
  try {
    const code = await run()
    if (typeof code === 'number') {
      process.exitCode = code
    }
  } catch (error) {
    if (error instanceof SecretNotApproved) {
      process.stderr.write(`${error.message}\n`)
      process.exitCode = error.exitCode
      return
    }
    throw error
  }
}

/** The `op` shim: `op run` and `op read` become approval cards; everything else is refused. */
async function opCommand(ctx: HandlerContext, args: readonly string[]): Promise<void> {
  const [verb, ...rest] = args
  const why = process.env.ORCA_SECRET_WHY?.trim() || `op ${verb ?? ''} from ${ctx.cwd}`
  if (verb === 'read') {
    const ref = rest.find((arg) => arg.startsWith('op://'))
    if (!ref) {
      bad('op read needs an op:// ref.')
    }
    await settle(() => revealSecret(ctx.client, revealPlan(['--ref', ref, '--why', why], ctx.cwd)))
    return
  }
  if (verb === 'run') {
    const split = rest.indexOf('--')
    const argv = split === -1 ? [] : rest.slice(split + 1)
    const asks = Object.entries(process.env).flatMap(([name, value]) =>
      value && parseSecretRef(value) ? ['--ref', value, '--env', name] : []
    )
    if (asks.length === 0) {
      bad('op run found no op:// refs in the environment. Use orca secret run --ref … --env ….')
    }
    await settle(() =>
      runWithSecrets(ctx.client, runPlan([...asks, '--why', why, '--', ...argv], ctx.cwd))
    )
    return
  }
  bad(
    `Bots can't run op ${verb ?? ''}. Use orca secret run --ref "op://…" --env NAME --why "…" -- <command>, or orca secret refs.`
  )
}

const SHIM = `#!/bin/sh
# Orca's op shim. In a bot's session, 1Password asks become approval cards in Orca
# (orca secret op); everywhere else this runs the real op further down PATH.
if [ -n "\${ORCA_BOT_TOOLS_TOKEN:-}" ]; then
  exec "\${ORCA_CLI_COMMAND:-orca}" secret op "$@"
fi
self_dir=$(cd "$(dirname "$0")" && pwd)
old_ifs=$IFS; IFS=:
for dir in $PATH; do
  [ "$dir" = "$self_dir" ] && continue
  [ -x "$dir/op" ] && { IFS=$old_ifs; exec "$dir/op" "$@"; }
done
echo "op: command not found" >&2
exit 127
`

export const SECRET_HANDLERS: Record<string, CommandHandler> = {
  'secret run': (ctx) =>
    settle(() => runWithSecrets(ctx.client, runPlan(ctx.rawArgs ?? [], ctx.cwd))),
  'secret reveal': (ctx) =>
    settle(() => revealSecret(ctx.client, revealPlan(ctx.rawArgs ?? [], ctx.cwd))),
  'secret op': (ctx) => opCommand(ctx, ctx.rawArgs ?? []),
  'secret refs': async (ctx) => {
    const botToken = readInjectedBotToken()
    const { result } = await ctx.client.call<SecretRefEntry[]>(
      'bots.secrets.refs',
      botToken ? { botToken } : {}
    )
    for (const entry of result) {
      for (const field of entry.fields) {
        process.stdout.write(`op://${entry.vault}/${entry.item}/${field}\n`)
      }
    }
  },
  'secret status': async (ctx) => {
    const { result } = await ctx.client.call<{
      broker: { locked: boolean; vault: string; backend: string } | null
      error: { message: string } | null
      hostKey: { enrolled: boolean } | null
      enrollCommand: string | null
    }>('bots.secrets.status')
    if (!result.broker) {
      process.stdout.write(`Secret access: not available (${result.error?.message ?? 'unknown'})\n`)
      return
    }
    process.stdout.write(
      `Secret access: ${result.broker.locked ? 'locked' : 'on'} · vault "${result.broker.vault}" · ${result.broker.backend} backend · this Orca ${result.hostKey?.enrolled ? 'is' : 'is NOT'} enrolled\n`
    )
    if (!result.hostKey?.enrolled && result.enrollCommand) {
      process.stdout.write(
        `Enrol it once, in Terminal (asks for your Mac password):\n  ${result.enrollCommand}\n`
      )
    }
  },
  'secret shim': async (ctx) => {
    const flags = parseSecretFlags(ctx.rawArgs ?? [])
    const dir = one(flags, 'dir') ?? process.env.ORCA_CLI_BIN_DIR
    if (!dir) {
      bad('Name the folder with --dir (one on your bots’ PATH, ahead of the real op).')
    }
    await mkdir(dir, { recursive: true })
    const path = join(dir, 'op')
    await writeFile(path, SHIM)
    await chmod(path, 0o755)
    process.stdout.write(`Wrote the op shim to ${path}.\n`)
  }
}

export const SECRET_COMMAND_KEYS = Object.keys(SECRET_HANDLERS)
