# Beads

Manage repo-local Beads issues (`bd`) from Orca without leaving your workflow, launch supervised workers directly from beads, and link beads to bot items for automatic closure.

## Targeting a repository

Every `ORCA beads` command (except `repos`) targets a repository:

- Omit `--repo` and `--path` to use the current working directory.
- Pass `--repo <selector>` using `id:<repoId>`, `name:<name>`, `path:<path>`, or a bare name/id/path from `ORCA beads repos`.
- Pass `--path <dir>` for an explicit directory path.
- Pass `--json` on any command for machine-readable output.

## Issue commands

```text
ORCA beads repos --json
ORCA beads status [--repo <selector> | --path <dir>] --json
ORCA beads init [--stealth] [--prefix <p>] [--repo <selector>] --json
ORCA beads ready [--type <t>] [--priority <0-4>] [--assignee <a>] [--label <l>] [--limit <n>] [--repo <selector>] --json
ORCA beads list [--status <open|in_progress|blocked|deferred|closed|all>] [--type <t>] [--priority <0-4>] [--assignee <a>] [--label <l>] [--parent <id>] [--search <q>] [--limit <n>] [--repo <selector>] --json
ORCA beads show <id> [--history] [--repo <selector>] --json
ORCA beads create "<title>" [--type <t>] [--priority <0-4>] [--description "<text>" | --description-file <path|->] [--assignee <a>] [--label <l> ...] [--parent <id>] [--blocks <id> ...] [--blocked-by <id> ...] [--repo <selector>] --json
ORCA beads update <id> [--title "<t>"] [--description "<text>" | --description-file <path|->] [--notes "<text>"] [--status <s>] [--priority <0-4>] [--type <t>] [--assignee <a>] [--add-label <l> ...] [--remove-label <l> ...] [--repo <selector>] --json
ORCA beads close <id> [--reason "<text>"] [--repo <selector>] --json
ORCA beads reopen <id> [--reason "<text>"] [--repo <selector>] --json
ORCA beads comment <id> "<text>" [--repo <selector>] --json
ORCA beads comment <id> --text-file <path|-> [--repo <selector>] --json
ORCA beads dep add <issueId> <dependsOnId> [--type <blocks|parent-child|related>] [--repo <selector>] --json
ORCA beads dep remove <issueId> <dependsOnId> [--repo <selector>] --json
```

Notes:

- `init` defaults to stealth mode (`--stealth`), keeping `.beads` local without polluting git history.
- `--label`, `--blocks`, `--blocked-by`, `--add-label`, and `--remove-label` are repeatable flags.

## Starting a worker from a bead

```text
ORCA beads start-worker <id> [--repo <selector> | --path <dir>] [--agent <agent>] [--model <id>] [--effort <level>] [--worktree <current|selector|new-child|new-top-level>] [--name <name>] [--base-branch <ref>] [--item <n>] [--spec "<extra-instructions>"] [--keep-open] [--from <handle>] --json
```

`start-worker` does three things in one step:

1. Fetches the bead via `beads.show` (including description, notes, open blockers/dependents, and recent comments).
2. Moves the bead from `open` to `in_progress` if it is still `open`.
3. Composes a self-contained worker spec with full bead context and completion instructions, launches a supervised worker via `orchestration.workerStart`, and prints the combined `{ bead, worker }` receipt.

## Linking beads to bot items & auto-close

Link a bead when creating or updating a bot item:

```text
ORCA bot item add --title "Fix auth redirect" --link bead:<repoId>::<beadId> --json
ORCA bot item link <itemNumber> bead:<repoId>::<beadId> --json
ORCA bot item link <itemNumber> bead:<beadId> --json
```

- Prefer `bead:<repoId>::<beadId>` (or `bead:<repoPath>::<beadId>`) when multiple repositories have `.beads` initialized; bare `bead:<beadId>` resolves by scanning local repositories with `.beads`.
- When a bot item transitions to `done` (`ORCA bot item done <n>` or `ORCA bot item set <n> --status done`), Orca automatically closes any open linked beads on a best-effort basis with reason `Closed with Orca bot item #<n>` (plus any close note).
- Pass `--item <n>` to `ORCA beads start-worker <id>` from a bot chat to link the launched worker to that bot item as well.
