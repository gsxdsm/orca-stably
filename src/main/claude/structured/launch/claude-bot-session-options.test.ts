import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { claudeProviderHandle } from '../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { agentSessionRecordFixture } from '../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { SessionMcpTools } from '../../../mcp-servers/session-mcp-tools'
import { NO_LINKED_SKILLS } from '../../../native-chat/native-chat-skill-roots'
import { claudeBotSessionOptions } from './claude-bot-session-options'
import { resolveClaudeLaunchPartFixture } from './claude-structured-launch-part.test-fixture'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true })
  }
})

it('keeps look-around runs ephemeral in Claude without stripping tools and still resumes legacy transcripts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'claude-look-around-'))
  roots.push(root)
  const accountHome = join(root, 'claude-home')
  const repo = join(root, 'repo')
  const savedSessionId = '11111111-1111-4111-8111-111111111111'
  const handle = claudeProviderHandle(savedSessionId, 'leaf-1')
  const resolve = async (readOnly: 'look-around' | null, hasSavedTranscript: boolean) => {
    const record = {
      ...agentSessionRecordFixture(),
      provider: 'claude',
      providerHandleChain: [
        { linkId: 'link-1', handle, origin: 'created' as const, mintedAtFence: 1, observedAt: 1 }
      ],
      accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: accountHome }
    }
    return resolveClaudeLaunchPartFixture(
      record,
      { cwd: repo, providerHandle: handle, readOnly },
      { hasTranscript: async () => hasSavedTranscript }
    )
  }

  const ephemeralLook = await resolve('look-around', false)
  expect(ephemeralLook.launch.options.persistSession).toBe(false)
  expect(ephemeralLook.launch.options.tools).toBeUndefined()
  expect(ephemeralLook.launch.options.strictMcpConfig).toBeUndefined()
  expect(ephemeralLook.launch.resumesTranscript).toBe(false)
  expect(ephemeralLook.launch.options.resume).toBeUndefined()
  expect(ephemeralLook.launch.options.sessionId).toBe(savedSessionId)

  const legacyLook = await resolve('look-around', true)
  expect(legacyLook.launch.options.persistSession).toBe(false)
  expect(legacyLook.launch.resumesTranscript).toBe(true)
  expect(legacyLook.launch.options.resume).toBe(savedSessionId)

  const normal = await resolve(null, false)
  expect(normal.launch.options.persistSession).toBeUndefined()
  expect(normal.launch.resumesTranscript).toBe(true)
  expect(normal.launch.options.resume).toBe(savedSessionId)
})

it('denies every MCP tool when a managed-mcp.json rules out strict MCP for a tidy-up', async () => {
  const options = await claudeBotSessionOptions(
    { instructions: async () => null, readOnly: 'reply-only' },
    NO_LINKED_SKILLS,
    SessionMcpTools.none,
    { refused: { envToDelete: [], mcpConfig: false }, mcpServersDelivery: 'initialize' },
    async () => true
  )
  expect(options.strictMcpConfig).toBeUndefined()
  expect(options.tools).toEqual([])
  expect(options.disallowedTools).toEqual(
    expect.arrayContaining(['mcp__*', 'ListMcpResourcesTool', 'ReadMcpResourceTool'])
  )
})

it('switches from --session-id to --resume after a Session ID already-in-use exit with null leafUuid', async () => {
  const root = mkdtempSync(join(tmpdir(), 'claude-session-id-collision-'))
  roots.push(root)
  const accountHome = join(root, 'claude-home')
  const repo = join(root, 'repo')
  const savedSessionId = '5677ea2f-21c9-474c-9e5f-042092ce90b1'
  const handle = claudeProviderHandle(savedSessionId, null)
  const resolve = (deathDetail: string | null) => {
    const base = agentSessionRecordFixture()
    const record = {
      ...base,
      provider: 'claude' as const,
      providerHandleChain: [
        { linkId: 'link-1', handle, origin: 'created' as const, mintedAtFence: 1, observedAt: 1 }
      ],
      accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: accountHome },
      lease: {
        ...base.lease,
        deathEvidence: deathDetail
          ? { kind: 'exit-observed' as const, detail: deathDetail, observedAt: 2, ownerFence: 1 }
          : null
      }
    }
    return resolveClaudeLaunchPartFixture(
      record,
      { cwd: repo, providerHandle: handle },
      { hasTranscript: async () => false }
    )
  }

  const fresh = await resolve(null)
  expect(fresh.launch.resumesTranscript).toBe(false)
  expect(fresh.launch.options.sessionId).toBe(savedSessionId)
  expect(fresh.launch.options.resume).toBeUndefined()

  const recovered = await resolve(
    `claude stream-json exited (code 1): Error: Session ID ${savedSessionId} is already in use.`
  )
  expect(recovered.launch.resumesTranscript).toBe(true)
  expect(recovered.launch.options.resume).toBe(savedSessionId)
  expect(recovered.launch.options.sessionId).toBeUndefined()
})

it('chooses --resume directly when route launchEnv supplies a custom CLAUDE_CONFIG_DIR with an existing transcript', async () => {
  const root = mkdtempSync(join(tmpdir(), 'claude-custom-config-dir-resume-'))
  roots.push(root)
  const accountHome = join(root, 'default-claude')
  const customConfigDir = join(root, 'omlx-claude-config')
  const repo = join(root, 'repo')
  const savedSessionId = '5677ea2f-21c9-474c-9e5f-042092ce90b1'
  const handle = claudeProviderHandle(savedSessionId, null)
  const base = agentSessionRecordFixture()
  const record = {
    ...base,
    provider: 'claude' as const,
    providerHandleChain: [
      { linkId: 'link-1', handle, origin: 'created' as const, mintedAtFence: 1, observedAt: 1 }
    ],
    accountHome: { variable: 'CLAUDE_CONFIG_DIR', path: accountHome }
  }
  const result = await resolveClaudeLaunchPartFixture(
    record,
    { cwd: repo, providerHandle: handle, launchEnv: { CLAUDE_CONFIG_DIR: customConfigDir } },
    { hasTranscript: async ({ claudeConfigDir }) => claudeConfigDir === customConfigDir }
  )

  expect(result.launch.resumesTranscript).toBe(true)
  expect(result.launch.options.resume).toBe(savedSessionId)
  expect(result.launch.options.sessionId).toBeUndefined()
})
