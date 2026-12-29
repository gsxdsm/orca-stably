import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Bot } from '../../../shared/bot-types'
import { proposalCreateParams, templateProposal } from '../../../shared/bots/create/bot-proposal'
import { BOT_TEMPLATES, botTemplate } from '../../../shared/bots/create/bot-templates'
import { botLookAround } from '../../../shared/bots/look-around/bot-look-around'
import { containsSecretLike } from '../../../shared/crash-reporting/crash-report-redaction'
import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../../shared/project/groups/project-group-types'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'
import { assertSafeBotHomeRelativePath, writeTemplateSeedFiles } from '../bot-template-seed-files'
import { BotController } from '../core/bot-controller'
import { botHomeFolder, localBotHomeFilesystem } from '../workspaces/bot-home'
import { createBotFromTemplate } from './bot-template-create'

const EXPECTED_SEEDED_FILES = [
  'SOUL.md',
  'MEMORY.md',
  'memory/proactivity.md',
  'skills/local-dev-loop/SKILL.md',
  'skills/proactive-partner/SKILL.md'
] as const

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function makeTestController(botsRoot: string): {
  bots: BotController
  saved: Bot[]
} {
  const saved: Bot[] = []
  const groups: ProjectGroup[] = []
  const workspaces: FolderWorkspace[] = []
  const store = {
    getSettings: () => ({}),
    getBots: () => [...saved],
    getBotsIncludingPending: () => [...saved],
    saveBot: (bot: Bot) => {
      const idx = saved.findIndex((entry) => entry.id === bot.id)
      if (idx === -1) {
        saved.push(bot)
      } else {
        saved[idx] = bot
      }
    },
    removeBot: (botId: string) => {
      const idx = saved.findIndex((entry) => entry.id === botId)
      if (idx !== -1) {
        saved.splice(idx, 1)
      }
    },
    getProjectGroups: () => [...groups],
    createProjectGroup: (input: { name: string; parentPath: string }) => {
      const group = { id: `group-${groups.length + 1}`, ...input } as ProjectGroup
      groups.push(group)
      return group
    },
    getFolderWorkspaces: () => [...workspaces],
    updateFolderWorkspace: () => {},
    flushPendingOrThrowAsync: async () => {}
  } as unknown as RuntimeStore

  const bots = new BotController({
    getStore: () => store,
    notifyBotsWritten: () => {},
    createFolderWorkspace: async (input) => {
      const ws = {
        id: `ws-${workspaces.length + 1}`,
        name: input.name,
        folderPath: input.folderPath,
        projectGroupId: input.projectGroupId
      } as FolderWorkspace
      workspaces.push(ws)
      return ws
    },
    deleteFolderWorkspace: async () => {},
    deleteBotAutomations: async () => {},
    botsRoot: () => botsRoot,
    slackIconsRoot: () => join(botsRoot, '.slack-icons'),
    shareRolesFile: () => join(botsRoot, 'bot-share-roles.json'),
    filesystem: localBotHomeFilesystem
  })

  return { bots, saved }
}

describe('local-coding-bot built-in template', () => {
  it('is registered with claude / local-smart defaults, Look Around paused, and no schedules', () => {
    const template = botTemplate('local-coding-bot')
    expect(template).not.toBeNull()
    expect(BOT_TEMPLATES.some((entry) => entry.id === 'local-coding-bot')).toBe(true)
    expect(template).toMatchObject({
      id: 'local-coding-bot',
      category: 'coding',
      name: 'Local Coding Bot',
      defaultAgent: 'claude',
      defaultLaunch: { model: 'local-smart' },
      schedules: [],
      skills: ['local-dev-loop', 'proactive-partner']
    })
    expect(template?.defaultLookAround?.on).toBe(false)

    const proposal = templateProposal(template!)
    expect(proposal.agent).toBe('claude')
    expect(proposal.launch).toEqual({ model: 'local-smart' })
    expect(proposalCreateParams(proposal, 'claude', { templatePackages: true }).launch).toEqual({
      model: 'local-smart'
    })
  })

  it('seeds all 5 secret-free files, sets claude/local-smart, pauses Look Around, and creates no schedules', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-local-coding-bot-'))
    tempDirs.push(root)
    const { bots } = makeTestController(root)
    const createdSchedules: unknown[] = []
    const template = botTemplate('local-coding-bot')!

    const bot = await createBotFromTemplate(
      {
        bots,
        filesystem: localBotHomeFilesystem,
        botsRoot: () => root,
        createPausedSchedule: async (_bot, schedule) => {
          createdSchedules.push(schedule)
        }
      },
      {
        name: 'My Local Coder',
        fromTemplate: { id: template.id, skills: [...template.skills] }
      }
    )

    expect(bot.templateId).toBe('local-coding-bot')
    expect(bot.agent).toBe('claude')
    expect(bot.launch).toEqual({ model: 'local-smart' })
    expect(botLookAround(bot).on).toBe(false)
    expect(createdSchedules).toHaveLength(0)

    const home = botHomeFolder(bot, root)
    const HARDCODED_BACKING_MODEL_PATTERN = /Qwen3\.8|Qwen4|omlx\//i
    const templateMetadataText = JSON.stringify(template)
    expect(templateMetadataText).not.toMatch(HARDCODED_BACKING_MODEL_PATTERN)

    for (const relPath of EXPECTED_SEEDED_FILES) {
      const content = await readFile(join(home, ...relPath.split('/')), 'utf8')
      expect(content.trim().length).toBeGreaterThan(0)
      expect(containsSecretLike(content)).toBe(false)
      expect(content).not.toMatch(HARDCODED_BACKING_MODEL_PATTERN)
    }

    const soul = await readFile(join(home, 'SOUL.md'), 'utf8')
    expect(soul).toContain('# My Local Coder')
    expect(soul).toContain('{{PROJECT_NAME}}')
    expect(soul).toContain('local-smart')
    expect(soul).toContain('local-ultra-fast')
    expect(soul).toContain('--agent claude --model local-fast')
    expect(soul).toContain('Long-Running Coding & Self-Verification Workflow')
    expect(soul).toContain('orca automations watch-pr')
    expect(soul).toContain('orca automations create --once')

    const memory = await readFile(join(home, 'MEMORY.md'), 'utf8')
    expect(memory).toContain('{{PROJECT_NAME}}')
    expect(memory).toContain('local-smart')
    expect(memory).toContain('local-fast')
    expect(memory).toContain('local-ultra-fast')

    const proactivity = await readFile(join(home, 'memory', 'proactivity.md'), 'utf8')
    expect(proactivity).toContain('Bot: My Local Coder')
    expect(proactivity).toContain('Project: {{PROJECT_NAME}}')

    const devLoop = await readFile(join(home, 'skills', 'local-dev-loop', 'SKILL.md'), 'utf8')
    expect(devLoop).toContain('name: local-dev-loop')
    expect(devLoop).toContain('local-smart')
    expect(devLoop).toContain('--model local-fast')
    expect(devLoop).toContain('local-ultra-fast')
    expect(devLoop).toContain('Implementer vs. Blind Verifier Split')
    expect(devLoop).toContain('Event-Driven Long-Running Loops')
    expect(devLoop).toContain('automations watch-pr')
    expect(devLoop).toContain('--status needs-you')

    const proactivePartner = await readFile(
      join(home, 'skills', 'proactive-partner', 'SKILL.md'),
      'utf8'
    )
    expect(proactivePartner).toContain('name: proactive-partner')
  })

  it('does not apply claude defaultLaunch when caller picks another agent', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-local-coding-bot-codex-'))
    tempDirs.push(root)
    const { bots } = makeTestController(root)

    const bot = await createBotFromTemplate(
      {
        bots,
        filesystem: localBotHomeFilesystem,
        botsRoot: () => root,
        createPausedSchedule: async () => {}
      },
      {
        name: 'Codex Coder',
        agent: 'codex',
        fromTemplate: { id: 'local-coding-bot', skills: ['local-dev-loop', 'proactive-partner'] }
      }
    )

    expect(bot.agent).toBe('codex')
    expect(bot.launch).toBeUndefined()
    expect(botLookAround(bot).on).toBe(false)
  })
})

describe('template seed file safety and non-clobbering', () => {
  it.each([
    '',
    '/abs/path.md',
    '../escape.md',
    'memory/../../escape.md',
    'memory\\win.md',
    'memory/\0bad.md',
    'AGENTS.md',
    'CLAUDE.md',
    'bot.json'
  ])('rejects unsafe path %j', (badPath) => {
    expect(() => assertSafeBotHomeRelativePath(badPath)).toThrow()
  })

  it('does not clobber existing files when re-applied with default overwrite=false', async () => {
    const home = await mkdtemp(join(tmpdir(), 'orca-seed-noclobbber-'))
    tempDirs.push(home)
    await writeFile(join(home, 'SOUL.md'), '# Custom Soul\n', 'utf8')

    const written = await writeTemplateSeedFiles(localBotHomeFilesystem, home, [
      { to: 'SOUL.md', text: '# Overwritten\n' },
      { to: 'memory/proactivity.md', text: '# Fresh Proactivity\n' }
    ])

    expect(written).toEqual(['memory/proactivity.md'])
    expect(await readFile(join(home, 'SOUL.md'), 'utf8')).toBe('# Custom Soul\n')
    expect(await readFile(join(home, 'memory', 'proactivity.md'), 'utf8')).toBe(
      '# Fresh Proactivity\n'
    )
  })
})
