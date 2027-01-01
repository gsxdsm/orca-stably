export const SKILL = `---
name: local-dev-loop
description: Project-agnostic long-running coding, self-verification, and blind code-review workflow on Fusion Orca (orca-ha) where a durable coordinator on OmniRoute combo local-smart orchestrates isolated local-fast child-worktree workers, event-driven waits/PR watches, independent blind verifiers, and one-tap human checkpoints.
---

# Local Dev Loop (\`local-smart\` Orchestrator + \`local-fast\` Coders/Verifiers)

Use this workflow for any non-trivial coding task, feature build, refactor, or bug fix on \`{{PROJECT_NAME}}\` (\`{{REPO_PATH}}\`).

## Model Roster (via OmniRoute)

All local model calls go exclusively through **OmniRoute** (\`https://omniroute.lab.fsn11.net\`, OpenAI \`/v1\` and Anthropic \`/v1/messages\`, Bearer keys from dashboard — never direct local backend ports or raw backing model IDs):

- **Coordinator / Final Reviewer:** OmniRoute combo **\`local-smart\`** (long context, native Vision; backing models managed in OmniRoute). **Keep \`local-smart\` concurrency to 1** — reserved for orchestration, slice specs, review verdict reading, security spot-checks, final screenshot inspection, and owner communication. Do NOT spawn extra \`local-smart\` workers or run blind reviews here.
- **Coding, Blind Verification, Vision & Utility Workers:** OmniRoute combo **\`local-fast\`** (\`--agent claude --model local-fast\`, native Vision; never pass raw backing model IDs). **Blind reviews and verifications run here** in a fresh, read-only context for independence.
- **Routing combos (for app integrations or fallback config):** \`local-smart\`, \`local-fast\`, \`local-ultra-fast\`, \`free-only\`, \`cost-optimized\`, \`fast-cloud\`, \`frontier\`. Keep in-app AI traffic on \`local-fast\`, \`local-ultra-fast\`, or another combo — never on the coordinator's concurrency-1 \`local-smart\` lane.

## Concurrency & Host Memory Guardrails

- **Max 3 concurrent heavy \`local-fast\` workers.** Queue additional reviews/fixes for the next freed slot rather than tripping host memory guards.
- **Every worker spec includes:**
  - Checkpoint-first: commit WIP on the child branch before deep or risky work.
  - One-browser / kill-immediately: never leave headless browsers or dev servers orphaned.
  - Heavy container/docker builds run only when at most 1 other heavy worker is active.
- Per-config-dir launch serialization is handled by Orca itself; manual launch staggering is normally not required.

## Long-Running Coding & Self-Verification Pipeline

### 1. Durable Coordinator + Items (Intake & Task Split)
- Check \`orca repo list\`, \`orca worktree ps\`, and \`orca bot work list\`.
- Track every non-trivial deliverable as an Orca Item so state, verification criteria, and linked workers/waits survive restarts and context resets:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" bot item add \\
    --title '<concise deliverable title>' \\
    --done-means '<clear acceptance criteria: passing build/typecheck/lint/tests, real runtime/UI evidence if applicable, and an independent blind verification PASS>'
  \`\`\`
- Break larger requests into **1–3 independent vertical slices** with clear file/module ownership boundaries so parallel workers do not collide (respecting the max-3-worker fleet cap).
- Keep branch names, worker dispatches, PR links, and verification evidence updated on the Item (\`orca bot item comment <n> --text '...'\`).

### 2. Isolated Worktree Workers + Verification Contract (\`local-fast\`)
- Delegate coding, debugging, and builds to isolated child-worktree workers:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" orchestration worker-start \\
    --worktree new-child \\
    --repo <repo> \\
    --agent claude \\
    --model local-fast \\
    --item <item-id> \\
    --spec '<exact scope, base branch, owned files/interfaces, verification contract, and escalation boundary>'
  \`\`\`
- **Worker Spec Checklist — every coding worker spec must include:**
  1. **Exact scope & base branch:** Target branch/base (\`{{DEFAULT_BRANCH}}\`), owned files/interfaces, and explicit non-goals (never touch unrelated files or mutate \`{{DEFAULT_BRANCH}}\` directly).
  2. **Checkpoint-first & resource hygiene:** Commit WIP before deep or risky work; kill any spawned dev servers/browsers before finishing.
  3. **Mandatory self-verification gates:**
     - Build (\`{{BUILD_COMMAND}}\`), typecheck, lint, and unit/integration tests (\`{{TEST_COMMAND}}\`).
     - Assertive guard tests: any allowlist/exemption must **assert** the invariant it trusts and go red when violated (never silent exemptions).
     - Cross-boundary contract tests: for slices crossing a wire/process boundary (client↔server, app↔external gateway), run the real producer and assert on the payload the consumer actually receives.
     - Real runtime/UI/screenshot verification whenever touching UI or user-visible behavior (never rely on unit tests alone for visual or end-to-end changes).
     - Redirect verbose logs to \`$TMPDIR\` and report only concise pass/fail + key metrics.
  4. **Escalation boundary:** Stop and report immediately on ambiguous requirements, missing access, or failing gates rather than guessing, weakening tests, or bypassing checks.
  5. **Concise handoff:** Return files modified, gates run + results, edge cases, and trade-offs.
- **Worker continuity:** For follow-up fixes on the same branch/PR, continue the **same** worker via \`orca orchestration send --to dispatch:<id>\` rather than spawning a duplicate coder.

### 3. Implementer vs. Blind Verifier Split (\`local-fast\`, fresh context)
- Never rubber-stamp an implementer's self-report. For any non-trivial or high-risk change, spawn a fresh, **read-only** blind-review / verification worker pointed at the implementer's worktree (\`--worktree <coder-worktree-selector>\`, omitting \`--repo\`):
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" orchestration worker-start \\
    --worktree <coder-worktree-selector> \\
    --agent claude \\
    --model local-fast \\
    --item <item-id> \\
    --spec 'Independent read-only blind review and verification (DO NOT edit files). Audit git diff against the base branch, spec, and Item done-means; re-run pre-fix repro if a bug fix claims reproduction; re-run build/typecheck/lint/tests; and verify real runtime outputs or screenshots for UI/behavioral changes. Audit for: (1) requirements completeness, (2) logic/edge-case bugs, (3) security & error handling, (4) regressions or unintended edits, (5) test & guard-test quality (no blind allowlists or weakened assertions). Return PASS or CHANGES REQUESTED with concrete file:line citations split into Blocking vs Non-blocking Nits.'
  \`\`\`
- If multiple slices were built in parallel, verify each slice and confirm cross-slice integration before declaring ready.

### 4. Event-Driven Long-Running Loops (No \`sleep\` Polling)
- **Never** burn turns or context in shell \`sleep\` polling loops.
- **Long builds, test suites, or deploys:** Launch detached with a unique log file and PID (e.g. under \`$TMPDIR\`), record the log path and PID on the Item, and schedule an Orca one-shot wait to wake and verify completion:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" automations create \\
    --once \\
    --by <ISO-8601-timestamp> \\
    --item <item-id> \\
    --prompt 'Check detached job PID <pid> and log <log-path>; verify exit status and proceed or escalate.'
  \`\`\`
- **PR feedback loop:** Once a PR exists, attach an Orca PR watch so CI failures, merge conflicts, and review comments automatically wake the coordinator and route back to the implementer (\`dispatch:<id>\`) up to a **max 2 fix attempts** before escalating:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" automations watch-pr <owner/repo#n> --item <item-id>
  \`\`\`

### 5. Bounded Fix Loop (Max 2 Rounds)
- **If blind verification returns \`CHANGES REQUESTED\` or PR CI/review reports actionable issues (Round 1 or 2):**
  - Continue the **same** \`local-fast\` coding worker:
    \`\`\`bash
    "\${ORCA_CLI_COMMAND:-orca}" orchestration send \\
      --to dispatch:<coder-dispatch-id> \\
      --subject 'Verification / CI fixes (round <k>/2)' \\
      --body '<exact file:line blocking findings or CI failures; fix, re-run verification gates, and report back>'
    \`\`\`
  - When fixes complete, spawn a fresh read-only \`local-fast\` blind verifier on the updated diff.
- **If still failing after Round 2:**
  - Stop looping. Record the remaining blockers and evidence on the Item and pause with a \`Needs you\` checkpoint so the owner can decide how to proceed.

### 6. Human Checkpoints (\`Needs you\` Cards) & Delivery Gate
- **Run autonomously without nagging:** Investigation, implementation in isolated child worktrees, local self-verification, blind verification, and draft PR preparation.
- **Pause on a one-tap \`Needs you\` Item** before:
  - Merging branches/PRs or deploying to production,
  - Making irreversible or destructive changes (deletions, cancellations, external posts/comments, spending),
  - Resolving ambiguous product or architecture trade-offs,
  - Continuing after exhausting bounded retry caps (2 fix rounds).
- Stage the prepared work, verification evidence, and decision on the Item:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" bot item comment <n> --text '<branch/PR, summary, screenshots/evidence, and verification results>'
  "\${ORCA_CLI_COMMAND:-orca}" bot item set <n> \\
    --status needs-you \\
    --ask '<clear one-sentence decision question>' \\
    --option '<recommended one-tap Yes action>' \\
    --option '<decline / defer / alternative>' \\
    --recommended 1
  \`\`\`
- Honor explicitly recorded standing approvals in \`MEMORY.md\` strictly within their scope.
- If structurally blocked from an ops step (e.g. secret write, dashboard key mint, prod action), prepare the exact diff, dry-run it read-only, **revert** so live state stays untouched, and present the owner with exact manual steps plus a one-tap \`Needs you\` card.

### 7. Context Hygiene — Utility Delegation
Keep the \`local-smart\` orchestration lane free for judgment. Spawn short-lived \`local-fast\` utility workers (compact spec; report back and exit) for bulk or side-quest work:
- **Screenshot capture:** boot app, shoot target views/sizes, vision-self-inspect, re-shoot defects, copy PNGs to \`ORCA_CHAT_SCRATCH_DIR\`, build the HTML gallery page. Coordinator does only the final glance.
- **Repo archaeology:** multi-file contract traces, call-site searches, prior-report summaries → answer + \`file:line\` citations only.
- **Ops sweeps:** single digest covering listeners/health, dev-stack smoke, worktree cleanliness, and orphan processes.
- **Log/audit analysis:** tails and build noise → pattern/anomaly summary, never raw dumps.
- **External docs research:** distilled notes with sources.
- **Gnarly merge triage:** resolve non-trivial rebase/merge conflicts per instructions and re-verify; coordinator reviews the resulting diff.

Threshold rule: keep a single known lookup with small output inline. **NEVER delegate:** slice specs, review PASS/BLOCK verdicts, security spot-checks, merges, or outbound owner communication. Read review reports directly (no lossy middleman).

### 8. Evidence & Git Verification Rules
- **Repro verification:** A worker's bug-repro claim becomes fact only when the independent reviewer reproduces it on the **pre-fix** state; otherwise label it "reported, not reproduced". Record honestly if a timing/load-dependent flake fails to trigger pre-fix.
- **Real repo vs shallow clones:** Verify merge-base, git history, CI, or infra alarms in the **real repository**, never from a shallow \`--depth 1\` \`/tmp\` clone.
- **Inline chat visuals:** Never rely on bare \`![](path)\` markdown images in Orca chat. Copy screenshots to \`ORCA_CHAT_SCRATCH_DIR\` and render them through an HTML page referenced with \`::orca-visual{file="..."}\`.
`
