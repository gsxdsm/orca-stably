import { homedir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { prepareClaudeLaunchAccount } from './claude-launch-account'
import {
  claudeDeathEvidenceProvesExistingSession,
  claudeLaunchResumesTranscript
} from './claude-structured-launch-home'

describe('Claude chat resume on a desktop-managed WSL host', () => {
  const savedHome = '/home/wsl/.local/share/orca/claude-profiles/previous/home'
  const systemHome = join(homedir(), '.claude')

  it.each(['last-message', null])(
    'resumes shared history and refuses history available only under the previous account (leaf %s)',
    async (leafUuid) => {
      const input = {
        router: undefined,
        leafUuid,
        providerSessionId: 'existing-chat',
        claudeConfigDir: systemHome,
        recordHome: savedHome,
        followDesktopSelection: true
      }
      await expect(
        claudeLaunchResumesTranscript({
          ...input,
          hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === systemHome
        })
      ).resolves.toBe(true)
      await expect(
        claudeLaunchResumesTranscript({
          ...input,
          hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === savedHome
        })
      ).rejects.toThrow('claude transcript is not in the selected account')
    }
  )
})

describe('Claude structured launch account auth', () => {
  const router = (provenance: string) => ({
    systemDefaultHome: () => '/home/user/.claude',
    prepareLaunch: async () => ({
      configDir: '/homes/b',
      provenance,
      envPatch: provenance === 'system' ? {} : { CLAUDE_CONFIG_DIR: '/homes/b' }
    })
  })

  it('drops an inherited OAuth token for a saved account and keeps it for System default', async () => {
    const inherited = { CLAUDE_CODE_OAUTH_TOKEN: 'account-a', ANTHROPIC_AUTH_TOKEN: 'gateway' }
    const managedEnv = { ...inherited }
    await prepareClaudeLaunchAccount(router('profile:b'), managedEnv, '/saved')
    expect(managedEnv).toEqual({ ANTHROPIC_AUTH_TOKEN: 'gateway', CLAUDE_CONFIG_DIR: '/homes/b' })

    const systemEnv = { ...inherited }
    await prepareClaudeLaunchAccount(router('system'), systemEnv, '/saved')
    expect(systemEnv).toEqual(inherited)
  })
})

describe('Claude resume recovery after Session ID already-in-use collision', () => {
  const sessionId = '5677ea2f-21c9-474c-9e5f-042092ce90b1'

  it('recognizes Claude session-id collision evidence only for the matching session id', () => {
    const detail = `claude stream-json exited (code 1): Error: Session ID ${sessionId} is already in use.`
    expect(claudeDeathEvidenceProvesExistingSession(detail, sessionId)).toBe(true)
    expect(
      claudeDeathEvidenceProvesExistingSession(detail, '116bcc06-2ebf-483b-90bd-698bf9c46b0a')
    ).toBe(false)
    expect(claudeDeathEvidenceProvesExistingSession('process exited (code 1)', sessionId)).toBe(
      false
    )
    expect(claudeDeathEvidenceProvesExistingSession(null, sessionId)).toBe(false)
  })

  it('switches to --resume when leafUuid is null and prior startup saw Session ID already in use', async () => {
    const detail = `claude stream-json exited (code 1): Error: Session ID ${sessionId} is already in use.`
    const base = {
      router: undefined,
      leafUuid: null,
      providerSessionId: sessionId,
      claudeConfigDir: '/Users/dev/.claude',
      recordHome: '/Users/dev/.claude',
      hasTranscript: async () => false
    }

    await expect(claudeLaunchResumesTranscript(base)).resolves.toBe(false)
    await expect(
      claudeLaunchResumesTranscript({ ...base, deathEvidenceDetail: detail })
    ).resolves.toBe(true)
    await expect(
      claudeLaunchResumesTranscript({ ...base, deathEvidenceDetail: detail, ephemeral: true })
    ).resolves.toBe(false)
  })

  it('still refuses history found in another managed account when deathEvidenceDetail proves existing session', async () => {
    const router = {
      accountHomes: () => ['/homes/other'],
      systemDefaultHome: () => '/homes/system'
    } as Parameters<typeof claudeLaunchResumesTranscript>[0]['router']
    const base = {
      router,
      leafUuid: null,
      providerSessionId: sessionId,
      claudeConfigDir: '/homes/selected',
      recordHome: '/homes/selected',
      deathEvidenceDetail: `claude stream-json exited (code 1): Error: Session ID ${sessionId} is already in use.`
    }

    await expect(
      claudeLaunchResumesTranscript({
        ...base,
        hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === '/homes/other'
      })
    ).rejects.toThrow('claude transcript is not in the selected account')

    await expect(
      claudeLaunchResumesTranscript({
        ...base,
        hasTranscript: async () => false
      })
    ).resolves.toBe(true)
  })

  it('chooses --resume directly when a custom route CLAUDE_CONFIG_DIR holds the transcript', async () => {
    const customDir = '/Users/dev/.omlx-claude-config'
    await expect(
      claudeLaunchResumesTranscript({
        router: undefined,
        leafUuid: null,
        providerSessionId: sessionId,
        claudeConfigDir: '/Users/dev/.claude',
        recordHome: '/Users/dev/.claude',
        envClaudeConfigDir: customDir,
        hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === customDir
      })
    ).resolves.toBe(true)
  })
})
