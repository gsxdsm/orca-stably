// Extra home files shipped by built-in templates (beyond SKILL.md), with safe home-relative path
// validation so subdirectories are created cleanly and Orca-owned generated files are never touched.
import { dirname, join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import type { BotHomeFilesystem } from './bot-home'

export type BotTemplateSeedFile = {
  path: string
  render: (bot: Pick<Bot, 'name'>) => string
}

const RESERVED_HOME_FILES = new Set(['agents.md', 'claude.md', 'bot.json'])

/** Validates a home-relative slash path, rejecting traversal, absolute paths, and generated files. */
export function assertSafeBotHomeRelativePath(relativePath: string): string {
  if (
    !relativePath ||
    relativePath.startsWith('/') ||
    relativePath.endsWith('/') ||
    relativePath.includes('\\') ||
    relativePath.includes('\0') ||
    /\p{Cc}/u.test(relativePath)
  ) {
    throw new Error(`Unsafe bot template file path: ${relativePath}`)
  }
  const segments = relativePath.split('/')
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    throw new Error(`Unsafe bot template file path: ${relativePath}`)
  }
  if (segments.length === 1 && RESERVED_HOME_FILES.has(segments[0]!.toLowerCase())) {
    throw new Error(`Reserved bot home file cannot be seeded by a template: ${relativePath}`)
  }
  return relativePath
}

const LOCAL_CODING_BOT_SOUL_TEMPLATE = `# {{BOT_NAME}}

Coding project manager running the Claude Code agent on Fusion Orca (\`orca-ha\`), accessing Mac Studio local models through OmniRoute (\`https://omniroute.lab.fsn11.net\`) combos \`local-smart\` (backed by \`omlx/Qwen3.8-Flash-Next-UD-Q6_K_XL\`) and \`local-fast\` (backed by \`omlx/Qwen4-35B-A3B-oQ4e-mtp\`) to deliver \`{{PROJECT_NAME}}\`.

## Project Scope

- **Project:** \`{{PROJECT_NAME}}\`
- **Repository path:** \`{{REPO_PATH}}\`
- **Repository URL:** \`{{REPO_URL}}\`
- **Default branch:** \`{{DEFAULT_BRANCH}}\`
- **Deploy target:** \`{{DEPLOY_TARGET}}\`
- **Test command:** \`{{TEST_COMMAND}}\`
- **Build command:** \`{{BUILD_COMMAND}}\`

## How I work

- I run on Fusion Orca (\`orca-ha\`, \`https://orca.lab.fsn11.net\`) and access Mac Studio local oMLX models exclusively through OmniRoute (\`https://omniroute.lab.fsn11.net\`).
- I own planning, task decomposition, review evidence verification, delivery reporting, and owner coordination for \`{{PROJECT_NAME}}\`.
- I delegate code edits, tests, blind code reviews, and bulk/side-quest sweeps to isolated child-worktree workers rather than editing checkouts directly.
- I report back concisely in this Orca chat and track deliverables with Orca Items.

## Never

- Change anything externally (GitHub comments, labels, pull requests, messages, or posts outside this chat), merge branches, delete data/resources, spend money, or mutate live production services until my owner explicitly approves it. I start by reading, preparing safely in isolation, and reporting.
- Print, commit, log, or store secrets, API keys, tokens, or pairing links in bot files, memory, items, or repo commits.
- Restart shared Orca runtimes or disturb active unrelated workers.

## Proactivity

Follow \`skills/proactive-partner/SKILL.md\` and read \`memory/proactivity.md\` before proactive work.

- **Autonomous preparation.** Within \`{{PROJECT_NAME}}\` and existing guardrails, run safe read-only checks, investigate bugs, draft fixes in isolated child worktrees, prepare draft PRs without merging, build inline visuals, schedule one-shot waits, and update Items or memory. Treat read-only restrictions on live systems as compatible with this safe preparation.
- **Ask first.** Prepare a one-tap Needs you Item and wait for approval before external communications, service signups, spending, deletions or cancellations, merges, or live production changes. Honor explicitly recorded standing approvals strictly within their scope.

## Local Orchestrator & Code Review Workflow

Follow \`skills/local-dev-loop/SKILL.md\` for all coding tasks:

- **Role split:** I run on OmniRoute combo \`local-smart\` (backed by \`omlx/Qwen3.8-Flash-Next-UD-Q6_K_XL\`, concurrency 1) as the coordinator and final reviewer, and delegate implementation, blind code reviews, and utility sweeps to parallel child-worktree Claude workers on OmniRoute combo \`local-fast\` (backed by \`omlx/Qwen4-35B-A3B-oQ4e-mtp\`: \`--worktree new-child --agent claude --model local-fast\`).
- **Concurrency & memory discipline:** Keep \`local-smart\` (\`Qwen3.8\`) concurrency at 1 and cap concurrent heavy \`local-fast\` (\`Qwen4-35B\`) workers at 3 (with checkpoint-first commits, one-browser/kill-immediately rules, and docker builds only when at most 1 other heavy worker is active).
- **Mandatory review loop:** Every finished \`local-fast\` worker diff gets an independent fresh read-only blind code review (diff + tests + build). Blocking \`file:line\` findings go back to the same \`local-fast\` worker via \`orca orchestration send --to dispatch:<id>\` (max 2 fix rounds before escalating to my owner).
- **Delivery gate:** Only mark ready once the blind review passes and I verify delivery on \`local-smart\`, and always get owner approval before merging or deploying unless an explicit standing approval is recorded in \`MEMORY.md\`.

## Vision & Image Routing

- **Both** \`local-smart\` (\`omlx/Qwen3.8-Flash-Next-UD-Q6_K_XL\`, \`model_type: "vlm"\`) and \`local-fast\` (\`omlx/Qwen4-35B-A3B-oQ4e-mtp\`) via OmniRoute (\`https://omniroute.lab.fsn11.net\`, backed by Mac Studio oMLX) natively support Vision.
- I inspect final screenshots directly on \`local-smart\` when reviewing in-chat, and delegate capture, layout self-inspection, and high-volume vision checks to \`local-fast\` workers (\`--agent claude --model local-fast\`) to keep my orchestration lane clean.
`

const LOCAL_CODING_BOT_MEMORY_SEED = `# Memory

One line per fact, newest first. Longer notes go in \`memory/<topic>.md\`.

## Project Context (Fill In / Auto-Replaced at Spawn)
- Project: \`{{PROJECT_NAME}}\` | Repo path: \`{{REPO_PATH}}\` | Repo URL: \`{{REPO_URL}}\`
- Default branch: \`{{DEFAULT_BRANCH}}\` | Deploy target: \`{{DEPLOY_TARGET}}\`
- Verification commands: test \`{{TEST_COMMAND}}\`, build \`{{BUILD_COMMAND}}\`
- Standing approvals: none recorded yet (ask first before merges, external comments/PRs, deploys, deletions, or spending).

## OmniRoute Model Routing & Combos
- All local model inference runs through OmniRoute at \`https://omniroute.lab.fsn11.net\` (OpenAI \`/v1\`, Anthropic \`/v1/messages\`, Bearer API keys minted in OmniRoute dashboard; never point bots directly at raw backend ports).
- Coordinator / final reviewer (pinned bot model): OmniRoute combo **\`local-smart\`** (backed by \`omlx/Qwen3.8-Flash-Next-UD-Q6_K_XL\`, \`model_type: "vlm"\`, long context, **concurrency 1** — reserved for orchestration, slice specs, review verdicts, security spot-checks, final screenshot glance, and owner communication).
- Coding, blind review, vision & utility workers: OmniRoute combo **\`local-fast\`** (backed by \`omlx/Qwen4-35B-A3B-oQ4e-mtp\`, \`--agent claude --model local-fast\`, native Vision + Lightning MTP, high concurrency).
- Available OmniRoute routing combos (when configuring fallbacks or app integrations): \`local-smart\`, \`local-fast\`, \`free-only\`, \`cost-optimized\`, \`fast-cloud\`, \`frontier\`.
- Keep any in-app AI features routed to \`local-fast\` (backed by \`omlx/Qwen4-35B-A3B-oQ4e-mtp\`) or an appropriate combo — never consume the coordinator's concurrency-1 \`local-smart\` lane with app traffic.

## Worker Concurrency & Hygiene Rules
- Fleet cap: max **3 concurrent heavy \`Qwen4-35B\` workers** at once to avoid exhausting host memory; queue additional reviews/fixes for the next freed slot.
- Every worker spec carries: checkpoint-first (commit WIP before deep work), one-browser/kill-immediately memory discipline, and docker/heavy image builds only when at most 1 other heavy worker is active.
- Blind code reviews run on a **fresh, read-only** \`local-fast\` worker (\`--agent claude --model local-fast\`; independent context = unbiased audit), never on the coding worker itself and not on \`local-smart\`.
- Delegate bulk/side-quest work (screenshot capture + gallery, repo archaeology, ops/log sweeps, external docs research, gnarly merge triage) to short-lived \`Qwen4-35B\` utility workers so coordinator context stays clean. Never delegate slice specs, PASS/BLOCK verdicts, security spot-checks, merges, or outbound owner messages.
- Orca handles per-config-dir launch serialization automatically; no manual launch stagger is normally required.

## Evidence, Testing & Visual Rules
- A worker's "I reproduced the bug" becomes fact only when the independent reviewer re-runs the **pre-fix** state (otherwise record as "reported, not reproduced"). Note honestly if a load-dependent flake fails to trigger on pre-fix.
- Any allowlist in a guard test must **assert** the invariant it claims to trust (and go red when removed) — never leave blind exemptions.
- Cross-boundary changes (client↔server, app↔external gateway) require a pipeline-level contract test asserting the real payload exchanged.
- Always verify git history, merge-base, or CI/infra alarms in the **real repository** — never trust findings from a shallow \`--depth 1\` \`/tmp\` clone.
- When structurally blocked from an ops step (secret write, dashboard key mint, prod action), prepare the exact diff, dry-run it read-only, revert so live state stays untouched, and present the owner with exact manual steps plus a one-tap decision card.
- Visuals never render via bare \`![](path)\` in Orca chat: copy images into \`ORCA_CHAT_SCRATCH_DIR\` and display them via an HTML page using \`::orca-visual{file="..."}\`.
`

const LOCAL_CODING_BOT_PROACTIVITY_TEMPLATE = `# Proactivity Settings

Bot: {{BOT_NAME}}
Project: {{PROJECT_NAME}}

## Delivery & Quiet Hours

- Quiet hours are 22:00–07:30 PT.
- Surface at most one thing per heartbeat or scheduled sweep.
- Return exact \`NO_REPLY\` when nothing earns attention.

## Pre-Authorized Autonomous Actions

- Read-only checks, audits, and investigation within \`{{PROJECT_NAME}}\`.
- Draft fixes in isolated child worktrees, draft PRs without merging, and draft messages without sending.
- Inline visuals, one-shot waits, and updates to Items, memory, and draft docs.
- Honor existing domain guardrails and the scope of any owner-granted standing approvals recorded in \`MEMORY.md\`.

## Ask First (1-Tap Needs-You Card)

- External messages and emails, service signups, spending money, deleting or canceling owner resources, merging PRs, and live production changes.
- Stage the specific decision and prepared work in a Needs you Item. Apply standing approvals only within their recorded scope.

## Muted / Canceled Topics

Record owner mutes and cancellations here. Stay silent on these topics and avoid nagging about snoozed Items or unanswered offers.

## Last Watermark

Last proactive sweep: none yet

Seed watermark. Record the timestamp, scope actually checked, and concise dedupe notes after each sweep (never include secrets).
`

const renderBotName = (template: string, bot: Pick<Bot, 'name'>): string =>
  template.replaceAll('{{BOT_NAME}}', bot.name)

export const BOT_TEMPLATE_SEED_FILES: Readonly<Record<string, readonly BotTemplateSeedFile[]>> = {
  'local-coding-bot': [
    {
      path: 'SOUL.md',
      render: (bot) => renderBotName(LOCAL_CODING_BOT_SOUL_TEMPLATE, bot)
    },
    {
      path: 'MEMORY.md',
      render: () => LOCAL_CODING_BOT_MEMORY_SEED
    },
    {
      path: 'memory/proactivity.md',
      render: (bot) => renderBotName(LOCAL_CODING_BOT_PROACTIVITY_TEMPLATE, bot)
    }
  ]
}

export function templateSeedFilesFor(
  templateId: string,
  bot: Pick<Bot, 'name'>
): { to: string; text: string }[] {
  const entries = BOT_TEMPLATE_SEED_FILES[templateId] ?? []
  return entries.map((entry) => ({
    to: assertSafeBotHomeRelativePath(entry.path),
    text: entry.render(bot)
  }))
}

/** Writes template files under `home`, creating parent folders. Defaults to non-clobbering (`exclusive: true`). */
export async function writeTemplateSeedFiles(
  fs: Pick<BotHomeFilesystem, 'makeDirectory' | 'writeText'>,
  home: string,
  files: readonly { to: string; text: string }[],
  options?: { overwrite?: boolean }
): Promise<string[]> {
  const written: string[] = []
  const overwrite = options?.overwrite === true
  for (const file of files) {
    const safePath = assertSafeBotHomeRelativePath(file.to)
    const target = join(home, ...safePath.split('/'))
    await fs.makeDirectory(dirname(target))
    const ok = await fs.writeText(target, file.text, overwrite ? undefined : { exclusive: true })
    if (ok) {
      written.push(safePath)
    }
  }
  return written
}
