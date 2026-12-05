import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const REPO_TARGET_FLAGS = [...GLOBAL_FLAGS, 'repo', 'path']

export const BEADS_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['beads', 'repos'],
    summary: 'List local repositories on the host and whether Beads is initialized',
    usage: 'orca beads repos [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca beads repos', 'orca beads repos --json']
  },
  {
    path: ['beads', 'status'],
    summary: 'Show Beads CLI availability, initialization state, prefix, and issue counts',
    usage: 'orca beads status [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: REPO_TARGET_FLAGS,
    examples: ['orca beads status', 'orca beads status --repo name:orca --json']
  },
  {
    path: ['beads', 'init'],
    summary: 'Initialize Beads in a repository (defaults to stealth mode)',
    usage:
      'orca beads init [--stealth | --no-stealth] [--prefix <p>] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'stealth', 'no-stealth', 'prefix'],
    booleanFlags: ['stealth', 'no-stealth'],
    examples: ['orca beads init --stealth', 'orca beads init --prefix orca --repo name:orca']
  },
  {
    path: ['beads', 'ready'],
    summary: 'List unblocked Beads issues ready for work',
    usage:
      'orca beads ready [--type <t>] [--priority <0-4>] [--assignee <a>] [--label <l>] [--limit <n>] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'type', 'priority', 'assignee', 'label', 'limit'],
    examples: ['orca beads ready', 'orca beads ready --priority 1 --limit 10 --json']
  },
  {
    path: ['beads', 'list'],
    summary: 'List Beads issues with optional status, type, priority, label, or search filters',
    usage:
      'orca beads list [--status <open|in_progress|blocked|deferred|closed|all>] [--type <t>] [--priority <0-4>] [--assignee <a>] [--label <l>] [--parent <id>] [--search <q>] [--limit <n>] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [
      ...REPO_TARGET_FLAGS,
      'status',
      'type',
      'priority',
      'assignee',
      'label',
      'parent',
      'search',
      'limit'
    ],
    examples: ['orca beads list --status open', 'orca beads list --search "auth" --limit 20 --json']
  },
  {
    path: ['beads', 'show'],
    summary: 'Show full details, dependencies, and comments for a Bead',
    usage: 'orca beads show <id> [--history] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'id', 'history'],
    booleanFlags: ['history'],
    positionalArgs: ['id'],
    examples: ['orca beads show bd-a1b2', 'orca beads show bd-a1b2 --history --json']
  },
  {
    path: ['beads', 'create'],
    summary: 'Create a new Bead issue',
    usage:
      'orca beads create <title> [--type <t>] [--priority <0-4>] [--description <text> | --description-file <path|->] [--assignee <a>] [--label <l> ...] [--parent <id>] [--blocks <id> ...] [--blocked-by <id> ...] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [
      ...REPO_TARGET_FLAGS,
      'title',
      'type',
      'priority',
      'description',
      'description-file',
      'assignee',
      'label',
      'parent',
      'blocks',
      'blocked-by'
    ],
    positionalArgs: ['title'],
    repeatableFlags: ['label', 'blocks', 'blocked-by'],
    examples: [
      'orca beads create "Fix login redirect" --type bug --priority 1',
      'orca beads create "Add CLI tests" --label cli --blocked-by bd-a1b2 --json'
    ]
  },
  {
    path: ['beads', 'update'],
    summary: 'Update fields or labels on an existing Bead',
    usage:
      'orca beads update <id> [--title <t>] [--description <text> | --description-file <path|->] [--notes <text>] [--status <open|in_progress|blocked|deferred|closed>] [--priority <0-4>] [--type <t>] [--assignee <a>] [--add-label <l> ...] [--remove-label <l> ...] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [
      ...REPO_TARGET_FLAGS,
      'id',
      'title',
      'description',
      'description-file',
      'notes',
      'status',
      'priority',
      'type',
      'assignee',
      'add-label',
      'remove-label'
    ],
    positionalArgs: ['id'],
    repeatableFlags: ['add-label', 'remove-label'],
    examples: [
      'orca beads update bd-a1b2 --status in_progress',
      'orca beads update bd-a1b2 --priority 0 --add-label urgent --json'
    ]
  },
  {
    path: ['beads', 'close'],
    summary: 'Close a Bead issue',
    usage: 'orca beads close <id> [--reason <text>] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'id', 'reason'],
    positionalArgs: ['id'],
    examples: ['orca beads close bd-a1b2 --reason "Fixed in PR #42"']
  },
  {
    path: ['beads', 'reopen'],
    summary: 'Reopen a closed Bead issue',
    usage: 'orca beads reopen <id> [--reason <text>] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'id', 'reason'],
    positionalArgs: ['id'],
    examples: ['orca beads reopen bd-a1b2 --reason "Regression found"']
  },
  {
    path: ['beads', 'comment'],
    summary: 'Add a comment to a Bead issue',
    usage:
      'orca beads comment <id> (<text> | --text <text> | --text-file <path|->) [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'id', 'text', 'text-file'],
    positionalArgs: ['id', 'text'],
    examples: [
      'orca beads comment bd-a1b2 "Root cause identified in auth middleware"',
      'orca beads comment bd-a1b2 --text-file notes.md --json'
    ]
  },
  {
    path: ['beads', 'dep', 'add'],
    summary: 'Add a dependency between two Beads issues',
    usage:
      'orca beads dep add <issueId> <dependsOnId> [--type <blocks|parent-child|related>] [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'issue-id', 'depends-on-id', 'type'],
    positionalArgs: ['issue-id', 'depends-on-id'],
    examples: ['orca beads dep add bd-b2c3 bd-a1b2 --type blocks']
  },
  {
    path: ['beads', 'dep', 'remove'],
    summary: 'Remove a dependency between two Beads issues',
    usage:
      'orca beads dep remove <issueId> <dependsOnId> [--repo <selector> | --path <dir>] [--json]',
    allowedFlags: [...REPO_TARGET_FLAGS, 'issue-id', 'depends-on-id'],
    positionalArgs: ['issue-id', 'depends-on-id'],
    examples: ['orca beads dep remove bd-b2c3 bd-a1b2']
  },
  {
    path: ['beads', 'start-worker'],
    summary: 'Claim a Bead (in_progress) and start a supervised Orca worker with full Bead context',
    usage:
      'orca beads start-worker <id> [--repo <selector> | --path <dir>] [--agent <agent>] [--model <id>] [--effort <level>] [--worktree <current|selector|new-child|new-top-level>] [--name <name>] [--base-branch <ref>] [--display-name <text>] [--comment <text>] [--setup <run|skip|inherit>] [--item <n>] [--spec <extra-instructions> | --spec-file <path|->] [--keep-open] [--on <saved-environment>] [--run <run_id>] [--timeout-ms <n>] [--retry-request <id>] [--from <handle>] [--json]',
    allowedFlags: [
      ...REPO_TARGET_FLAGS,
      'id',
      'agent',
      'model',
      'effort',
      'worktree',
      'name',
      'base-branch',
      'display-name',
      'comment',
      'setup',
      'item',
      'spec',
      'spec-file',
      'keep-open',
      'on',
      'run',
      'timeout-ms',
      'retry-request',
      'from'
    ],
    positionalArgs: ['id'],
    identityFlagRoles: { from: 'caller' },
    notes: [
      'Moves the bead to in_progress if currently open, then launches a supervised worker with the bead title, description, notes, blockers, dependents, and recent comments.',
      'Pass --item <n> from a bot chat to link the worker to that bot item.'
    ],
    examples: [
      'orca beads start-worker bd-a1b2 --agent codex --worktree new-child',
      'orca beads start-worker bd-a1b2 --repo name:orca --agent claude --item 12 --json'
    ]
  }
]
