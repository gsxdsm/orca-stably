import { realpath } from 'node:fs/promises'
import { isLegacyAgentSessionAccountHome } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { isWslUncPath } from '../../../../shared/file-access/wsl-paths'
import { readEnvironmentVariable } from '../../../../shared/shell/launch/environment-overlay'
import type { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import { AgentSessionPreSpawnError } from '../../../native-chat/agent-session-wire/providers/structured-agent-session-adapter-errors'
import { resolveSessionFilePath } from '../../../native-chat/session-file-resolver'
import { joinClaudeProjectsPath } from '../../../native-chat/transcript-discovery/session-file-resolver-claude-probe'
import { prepareClaudeLaunchAccount } from './claude-launch-account'

/** Follow the current account selection and pin its environment for this launch. */
export async function resolveClaudeStructuredLaunchHome(
  router: ClaudeProfileRouter | undefined,
  env: Record<string, string>,
  recordHome: string
): Promise<string> {
  return (await prepareClaudeLaunchAccount(router, env, recordHome)).home
}

/** Where the chat last ran; launches follow the selection, so it can differ from the record's home. */
export function claudeLastLaunchedHome(record: AgentSessionRecord): string | undefined {
  const launched = record.launchedAccount?.accountHome
  return launched && isLegacyAgentSessionAccountHome(launched) ? launched.path : undefined
}

/** Custom CLAUDE_CONFIG_DIR supplied via route/launch overlay env, if any. */
export function claudeOverlayConfigDir(
  overlay: Readonly<Record<string, string>> | undefined
): string | undefined {
  return overlay ? readEnvironmentVariable(overlay, 'CLAUDE_CONFIG_DIR')?.trim() : undefined
}

async function claudeTranscriptExists(input: {
  providerSessionId: string
  claudeConfigDir: string
  cwd?: string
  cwdBucketOnly?: boolean
}): Promise<boolean> {
  const path = await resolveSessionFilePath('claude', input.providerSessionId, {
    claudeProjectsDir: joinClaudeProjectsPath(input.claudeConfigDir, 'projects'),
    cwd: input.cwd,
    cwdBucketOnly: input.cwdBucketOnly
  })
  return path !== null
}

/** Claude rejects `--session-id <id>` with "Session ID <id> is already in use" when its
 *  active config dir (for example a wrapper's CLAUDE_CONFIG_DIR) already holds that transcript. */
export function claudeDeathEvidenceProvesExistingSession(
  detail: string | null | undefined,
  providerSessionId: string
): boolean {
  if (!detail || !providerSessionId) {
    return false
  }
  return detail.includes(`Session ID ${providerSessionId} is already in use`)
}

/** A stored leaf implies resume; refuse known history in another account instead of starting fresh. */
export async function claudeLaunchResumesTranscript(input: {
  router: ClaudeProfileRouter | undefined
  leafUuid: string | null
  /** The chat took over a saved conversation, which has no leaf until its first turn here. */
  adopted?: boolean
  providerSessionId: string
  claudeConfigDir: string
  recordHome: string
  /** The home the chat last ran in, which may hold its transcript or rewind fork. */
  launchedHome?: string
  /** The launch cwd; Claude keeps its transcript in this folder's project bucket. */
  cwd?: string
  /** Claude's --session-id collision check reads only the cwd's bucket, so skip the every-bucket scan. */
  cwdBucketOnly?: boolean
  /** Ephemeral runs write no transcript, so a missing file starts fresh even with a saved leaf. */
  ephemeral?: boolean
  followDesktopSelection?: boolean
  /** Custom CLAUDE_CONFIG_DIR supplied via route/launch env (e.g. omlx-claude-config). */
  envClaudeConfigDir?: string | null
  /** Prior startup exit detail; a Session ID already-in-use exit proves the transcript exists. */
  deathEvidenceDetail?: string | null
  hasTranscript?: typeof claudeTranscriptExists
}): Promise<boolean> {
  const { router, providerSessionId, claudeConfigDir, cwd, cwdBucketOnly } = input
  const hasHistory =
    input.leafUuid !== null ||
    input.adopted === true ||
    claudeDeathEvidenceProvesExistingSession(input.deathEvidenceDetail, providerSessionId)
  if (!input.ephemeral && !router && !input.followDesktopSelection && hasHistory) {
    return true
  }
  const hasTranscript = input.hasTranscript ?? claudeTranscriptExists
  if (await hasTranscript({ providerSessionId, claudeConfigDir, cwd, cwdBucketOnly })) {
    return true
  }
  const envConfigDir = input.envClaudeConfigDir?.trim()
  if (
    !router &&
    envConfigDir &&
    envConfigDir !== claudeConfigDir &&
    (await hasTranscript({ providerSessionId, claudeConfigDir: envConfigDir, cwd, cwdBucketOnly }))
  ) {
    return true
  }
  if (!hasHistory && !input.followDesktopSelection) {
    return false
  }
  const chatHomes = [input.recordHome, ...(input.launchedHome ? [input.launchedHome] : [])]
  const otherHomes = router
    ? [...chatHomes, ...router.accountHomes(), router.systemDefaultHome()]
    : input.followDesktopSelection
      ? chatHomes
      : []
  // Linked accounts share one projects folder; an unresolved one (null) is always searched.
  const resolveProjects = async (home: string): Promise<string | null> =>
    isWslUncPath(home) ? null : realpath(joinClaudeProjectsPath(home, 'projects')).catch(() => null)
  const searched = new Set([await resolveProjects(claudeConfigDir)])
  for (const home of new Set(otherHomes.filter((home) => home !== claudeConfigDir))) {
    const projects = await resolveProjects(home)
    if (projects !== null && searched.has(projects)) {
      continue
    }
    searched.add(projects)
    if (await hasTranscript({ providerSessionId, claudeConfigDir: home, cwd, cwdBucketOnly })) {
      throw new AgentSessionPreSpawnError(
        new Error('claude transcript is not in the selected account'),
        { reason: 'historyInOtherAccount' }
      )
    }
  }
  // Ephemeral runs write no transcript, so a saved leaf starts fresh when no home holds one.
  return hasHistory && !input.ephemeral
}
