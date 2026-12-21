export const SKILL = `---
name: local-dev-loop
description: Project-agnostic coding orchestration and blind code-review workflow on Fusion Orca (orca-ha) where a coordinator on OmniRoute combo local-smart (backed by omlx/Qwen3.8-Flash-Next-UD-Q6_K_XL) orchestrates parallel OmniRoute combo local-fast (backed by omlx/Qwen4-35B-A3B-oQ4e-mtp) child-worktree coding workers and independent local-fast blind reviews before delivery.
---

# Local Dev Loop (Qwen3.8 Orchestrator + Qwen4-35B Coders/Reviewers)

Use this workflow for any non-trivial coding task, feature build, refactor, or bug fix on \`{{PROJECT_NAME}}\` (\`{{REPO_PATH}}\`).

## Model Roster (Mac Studio oMLX via OmniRoute)

All local model calls go exclusively through **OmniRoute** (\`https://omniroute.lab.fsn11.net\`, OpenAI \`/v1\` and Anthropic \`/v1/messages\`, Bearer keys from dashboard — never direct local backend ports):

- **Coordinator / Final Reviewer:** OmniRoute combo **\`local-smart\`** (backed by \`omlx/Qwen3.8-Flash-Next-UD-Q6_K_XL\`, \`model_type: "vlm"\`, long context). **Keep \`local-smart\` concurrency to 1** — reserved for orchestration, slice specs, review verdict reading, security spot-checks, final screenshot inspection, and owner communication. Do NOT spawn extra \`local-smart\` workers or run blind reviews here.
- **Coding, Blind Review, Vision & Utility Workers:** OmniRoute combo **\`local-fast\`** (backed by \`omlx/Qwen4-35B-A3B-oQ4e-mtp\`, \`--agent claude --model local-fast\`, native Vision + Lightning MTP). **Blind reviews run here** in a fresh, read-only context for independence.
- **Routing combos (for app integrations or fallback config):** \`local-smart\`, \`local-fast\`, \`free-only\`, \`cost-optimized\`, \`fast-cloud\`, \`frontier\`. Keep in-app AI traffic on \`local-fast\` or a combo — never on the coordinator's concurrency-1 \`local-smart\` lane.

## Concurrency & Host Memory Guardrails

- **Max 3 concurrent heavy \`Qwen4-35B\` workers.** Queue additional reviews/fixes for the next freed slot rather than tripping host memory guards.
- **Every worker spec includes:**
  - Checkpoint-first: commit WIP on the child branch before deep or risky work.
  - One-browser / kill-immediately: never leave headless browsers or dev servers orphaned.
  - Heavy container/docker builds run only when at most 1 other heavy worker is active.
- Per-config-dir launch serialization is handled by Orca itself; manual launch staggering is normally not required.

## 5-Step Repeatable Pipeline

### 1. Intake, Item, and Task Split
- Check \`orca repo list\`, \`orca worktree ps\`, and \`orca bot work list\`.
- Create an Orca Item for the deliverable:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" bot item add \\
    --title '<concise deliverable title>' \\
    --done-means '<clear acceptance criteria including passing tests, build, and an independent blind review>'
  \`\`\`
- Break larger requests into **1–3 independent vertical slices** with clear file/module ownership boundaries so parallel workers do not collide (respecting the max-3-worker fleet cap).

### 2. Implement in Isolated Child Worktrees (\`Qwen4-35B\`)
- Spawn each coding slice in its own isolated child worktree:
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" orchestration worker-start \\
    --worktree new-child \\
    --repo <repo> \\
    --agent claude \\
    --model local-fast \\
    --item <item-id> \\
    --spec '<scope, owned files/interfaces, constraints, checkpoint-first rule, and required verification>'
  \`\`\`
- Every coding worker spec **must** require:
  1. Minimal, focused changes on the child worktree branch (never touch \`{{DEFAULT_BRANCH}}\` or unrelated files).
  2. Meaningful unit/integration tests for new logic or bug fixes.
  3. Assertive guard tests: any allowlist/exemption must **assert** the invariant it trusts and go red when violated (never silent exemptions).
  4. Running typecheck, tests (\`{{TEST_COMMAND}}\`), and build (\`{{BUILD_COMMAND}}\`) before finishing, redirecting verbose logs to \`$TMPDIR\` and reporting only pass/fail + key metrics.
  5. For any slice crossing a wire/process boundary (client↔server, app↔external gateway): a **pipeline-level contract test** running the real producer and asserting on the payload the consumer actually receives.
  6. Returning a concise summary of files modified, tests run, edge cases, and trade-offs.

### 3. Independent Blind Code Review (\`Qwen4-35B\`, fresh context)
- When a coder finishes, **never rubber-stamp its self-report**.
- Spawn a fresh, **read-only** \`Qwen4-35B\` reviewer pointed at the coder's worktree (\`--worktree <coder-worktree-selector>\`, omitting \`--repo\`):
  \`\`\`bash
  "\${ORCA_CLI_COMMAND:-orca}" orchestration worker-start \\
    --worktree <coder-worktree-selector> \\
    --agent claude \\
    --model local-fast \\
    --item <item-id> \\
    --spec 'Independent read-only code review (DO NOT edit files). Inspect git diff against the base branch, re-run pre-fix repro if a bug fix claims reproduction, run typecheck/tests/build, and audit for: (1) requirements completeness, (2) logic/math/edge-case bugs, (3) security & error handling, (4) regressions or unintended edits, (5) test & guard-test quality (no blind allowlists). Return a clear verdict: PASS or CHANGES REQUESTED, with concrete file:line citations split into Blocking vs Non-blocking Nits.'
  \`\`\`
- If multiple slices were built in parallel, review each slice and verify cross-slice integration before merging.

### 4. Fix Loop (Max 2 Rounds)
- **If \`CHANGES REQUESTED\` (Round 1 or 2):**
  - Continue the **same** \`Qwen4-35B\` coding worker (do not spawn a brand-new coder):
    \`\`\`bash
    "\${ORCA_CLI_COMMAND:-orca}" orchestration send \\
      --to dispatch:<coder-dispatch-id> \\
      --subject 'Code review fixes (round <k>/2)' \\
      --body '<exact file:line blocking findings from the review; fix, re-run tests/build, and report back>'
    \`\`\`
  - When the coding worker reports fixes complete, spawn a fresh \`Qwen4-35B\` reviewer on the updated diff.
- **If still failing after Round 2:**
  - Stop looping. Record the remaining blockers on the Item and pause with \`Needs you\` so the owner can decide how to proceed.

### 5. Delivery Gate (Ask First)
- Once the blind review returns **\`PASS\`**:
  - Record the branch/worktree, summary of changes, screenshots (if UI changed), and verification results on the Item (\`orca bot item comment <n> --text '...'\`).
  - **Never merge, deploy, push public comments, or open external PRs without owner approval** — except where the owner explicitly recorded a standing approval in \`MEMORY.md\` (honor it strictly within its scope).
  - If structurally blocked from an ops step (e.g. secret write, dashboard key mint, prod action), prepare the exact diff, dry-run it read-only, **revert** so live state stays untouched, and present the owner with exact manual steps plus a one-tap \`Needs you\` decision card.

### 6. Context Hygiene — Utility Delegation
Keep the \`Qwen3.8\` orchestration lane free for judgment. Spawn short-lived \`Qwen4-35B\` utility workers (compact spec; report back and exit) for bulk or side-quest work:
- **Screenshot capture:** boot app, shoot target views/sizes, vision-self-inspect, re-shoot defects, copy PNGs to \`ORCA_CHAT_SCRATCH_DIR\`, build the HTML gallery page. Coordinator does only the final glance.
- **Repo archaeology:** multi-file contract traces, call-site searches, prior-report summaries → answer + \`file:line\` citations only.
- **Ops sweeps:** single digest covering listeners/health, dev-stack smoke, worktree cleanliness, and orphan processes.
- **Log/audit analysis:** tails and build noise → pattern/anomaly summary, never raw dumps.
- **External docs research:** distilled notes with sources.
- **Gnarly merge triage:** resolve non-trivial rebase/merge conflicts per instructions and re-verify; coordinator reviews the resulting diff.

Threshold rule: keep a single known lookup with small output inline. **NEVER delegate:** slice specs, review PASS/BLOCK verdicts, security spot-checks, merges, or outbound owner communication. Read review reports directly (no lossy middleman).

### 7. Evidence & Git Verification Rules
- **Repro verification:** A worker's bug-repro claim becomes fact only when the independent reviewer reproduces it on the **pre-fix** state; otherwise label it "reported, not reproduced". Record honestly if a timing/load-dependent flake fails to trigger pre-fix.
- **Real repo vs shallow clones:** Verify merge-base, git history, CI, or infra alarms in the **real repository**, never from a shallow \`--depth 1\` \`/tmp\` clone.
- **Inline chat visuals:** Never rely on bare \`![](path)\` markdown images in Orca chat. Copy screenshots to \`ORCA_CHAT_SCRATCH_DIR\` and render them through an HTML page referenced with \`::orca-visual{file="..."}\`.
`
