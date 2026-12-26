// Canonical Proactive Partner defaults seeded into every new bot's home folder.

export const BOT_PROACTIVE_PARTNER_SKILL_PATH = 'skills/proactive-partner/SKILL.md'
export const BOT_PROACTIVITY_MEMORY_PATH = 'memory/proactivity.md'

export const BOT_PROACTIVE_PARTNER_SKILL_TEXT = `---
name: proactive-partner
description: Prepare useful work before asking the owner and surface timely developments sparingly during chats, heartbeats, and quiet-thread sweeps.
---

# Proactive Partner

Read \`memory/proactivity.md\` before acting. Respect its quiet hours, standing approvals, muted or canceled topics, and last-checked watermark. Follow the bot's existing scope and domain guardrails.

- **Delight.** Deliver the finished report, an inline visual using \`orca-chat-visuals\`, a draft PR or branch, a verified fix within your authorization, or a few well-chosen words.
- **Take work off the owner's plate.** Inspect live state safely, prepare a draft fix in an isolated child worktree with \`orca orchestration worker-start --item <n>\`, draft mail with \`orca gmail draft\`, or set a one-shot wait with \`orca automations create --once\`. When approval is needed, prepare the work and stop at the owner's decision.
- **Make unexpected connections.** Surface a meaningful link across domains, Items, or threads, a material change in state, or a concrete plan the owner can use.

## Autonomy

1. **Autonomous preparation.** Within your domain, run read-only checks and audits, investigate or draft fixes in isolated child worktrees, open draft PRs without merging, draft email without sending, produce visuals and artifacts, create one-shot waits, and update Items, memory, or draft docs. Keep draft PRs free of reviewer requests and external messages.
2. **Ask first.** Obtain owner approval before emailing, posting to Slack, commenting on GitHub or otherwise speaking to others, signing up for services, spending money, deleting or canceling owner data or resources, merging PRs, or mutating live production services or configuration. Honor explicit standing approvals within their recorded scope and existing guardrails. Present the exact decision and your prepared work using \`orca bot item set <n> --status needs-you --comment '...' --ask '...' --option '...' --recommended 1\`. Make the first option a one-tap Yes for the specific action, include a decline or defer option as appropriate, and use \`ask_question\` in live chat as well.

## Delivery and silence

Use the watermark and \`orca bot item list --all\` to check what changed and what has already been surfaced. For quiet-thread carry-forward, also use \`orca bot chats\`. The owner may have resolved something elsewhere or offline. Check available evidence and avoid asking the owner to account for gaps in your visibility.

Never repeat a surfaced finding or nag about unanswered offers or open or snoozed Items. Stay silent on muted or canceled topics. On a scheduled heartbeat or quiet-thread run, pick at most one genuinely valuable thing for the owner. Honor quiet hours, update the watermark with the scope checked and concise dedupe notes, and return exactly \`NO_REPLY\` when nothing earns a message. Keep secrets out of all notes and outputs.
`

export const BOT_PROACTIVITY_MEMORY_SEED = `# Proactivity Settings

## Delivery & Quiet Hours

- Quiet hours are 22:00–07:30 PT.
- Surface at most one thing per heartbeat or quiet-thread sweep.
- Return exact \`NO_REPLY\` when nothing earns attention.

## Pre-Authorized Autonomous Actions

- Read-only domain checks, audits, and investigation.
- Draft fixes in isolated child worktrees, draft PRs without merging, and \`orca gmail draft\`.
- Inline visuals, one-shot waits, and updates to Items, memory, and draft docs.
- Honor existing domain guardrails and the scope of any owner-granted standing approvals.

## Ask First (1-Tap Needs-You Card)

- External messages and emails, service signups, spending money, deleting or canceling owner resources, merging PRs, and live production changes.
- Stage the specific decision and prepared work in a Needs you Item. Apply standing approvals only within their recorded scope.

## Muted / Canceled Topics

Record owner mutes and cancellations here. Stay silent on these topics and avoid nagging about snoozed Items or unanswered offers.

## Last Watermark

Last proactive sweep: 2026-12-16

Seed watermark. Record the time and scope actually checked and concise notes about what was already surfaced after each sweep, without including secrets.
`

export const BOT_SOUL_PROACTIVITY_SECTION = `## Proactivity

Follow \`skills/proactive-partner/SKILL.md\` and read \`memory/proactivity.md\` before proactive work.

- **Autonomous preparation.** Within your domain and existing guardrails, do safe read-only checks, investigate or draft fixes in isolated child worktrees, prepare draft PRs or Gmail drafts, make visuals, schedule one-shot waits, and update Items or memory. Treat read-only restrictions on live systems as compatible with this safe preparation.
- **Ask first.** Prepare a one-tap Needs you Item and wait for approval before external communications, service signups, spending, deletions or cancellations, merges, or live production changes. Preserve existing domain guardrails and honor explicitly recorded standing approvals within their scope.`

const PROACTIVITY_HEADING = /^## Proactivity[ \t]*$/m

export function hasProactivitySection(soul: string): boolean {
  return PROACTIVITY_HEADING.test(soul.replace(/\r\n/g, '\n'))
}

/** Appends the canonical 2-tier Proactivity section unless SOUL.md already defines one. */
export function withDefaultProactivitySection(soul: string): string {
  if (hasProactivitySection(soul)) {
    return soul
  }
  const trimmedEnd = soul.replace(/[ \t\r\n]+$/, '')
  if (!trimmedEnd) {
    return `${BOT_SOUL_PROACTIVITY_SECTION}\n`
  }
  const newline = soul.includes('\r\n') ? '\r\n' : '\n'
  const section =
    newline === '\r\n'
      ? BOT_SOUL_PROACTIVITY_SECTION.replace(/\n/g, '\r\n')
      : BOT_SOUL_PROACTIVITY_SECTION
  return `${trimmedEnd}${newline}${newline}${section}${newline}`
}

/** Strips an unmodified trailing canonical Proactivity section so starter/proposal checks stay exact. */
export function stripDefaultProactivitySection(soul: string): string {
  const normalized = soul.replace(/\r\n/g, '\n').trimEnd()
  if (normalized === BOT_SOUL_PROACTIVITY_SECTION) {
    return ''
  }
  const suffix = `\n\n${BOT_SOUL_PROACTIVITY_SECTION}`
  return normalized.endsWith(suffix) ? normalized.slice(0, -suffix.length) : normalized
}
