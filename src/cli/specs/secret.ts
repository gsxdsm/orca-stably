import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const SECRET_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['secret', 'run'],
    argumentMode: 'passthrough',
    summary:
      "Run one command with a 1Password value your owner approves on a card in this bot's chat",
    usage:
      'orca secret run --ref "op://Orca agents/<item>/<field>" --env NAME [--ref … --env …] --why "<reason>" [--item <n>] [--wait 10m] -- <command> [args…]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      "Blocks until your owner answers. The value goes only into the command's environment; Orca replaces it in the command's output with <concealed by Orca>.",
      'Exit code 77 means not approved (denied, expired after 10 min, paused or locked): tell your owner, do not retry in a loop.',
      'A chat grant ("Allow in this chat") covers the same ref from this chat for its time without a new card.'
    ],
    examples: [
      'orca secret run --ref "op://Orca agents/npm publish/token" --env NPM_TOKEN --why "publish 1.4 to npm" -- npm publish'
    ]
  },
  {
    path: ['secret', 'reveal'],
    argumentMode: 'passthrough',
    summary:
      'Ask to see a 1Password value itself; its own red-warning card, never covered by a grant',
    usage:
      'orca secret reveal --ref "op://Orca agents/<item>/<field>" --why "<reason>" [--item <n>]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: [
      'Prefer orca secret run: a revealed value lands in your transcript. Use reveal only when no command can take it from the environment.'
    ]
  },
  {
    path: ['secret', 'op'],
    argumentMode: 'passthrough',
    summary: "The op shim: maps `op run` and `op read` onto Orca's approval cards",
    usage: 'orca secret op <run|read> …',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ['Set ORCA_SECRET_WHY to give the card a reason.']
  },
  {
    path: ['secret', 'refs'],
    argumentMode: 'passthrough',
    summary: 'List the op:// refs bots may ask for (names only, never values)',
    usage: 'orca secret refs',
    allowedFlags: [...GLOBAL_FLAGS]
  },
  {
    path: ['secret', 'status'],
    argumentMode: 'passthrough',
    summary: 'Whether secret access is set up, locked, and this Orca enrolled',
    usage: 'orca secret status',
    allowedFlags: [...GLOBAL_FLAGS]
  },
  {
    path: ['secret', 'shim'],
    argumentMode: 'passthrough',
    summary: "Write the op shim into a folder on bots' PATH (default: this Orca's CLI folder)",
    usage: 'orca secret shim [--dir <folder>]',
    allowedFlags: [...GLOBAL_FLAGS]
  }
]
