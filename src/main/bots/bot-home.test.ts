import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../shared/bot-types'
import { botFolderName } from '../../shared/bots/bot-folder-name'
import {
  BOT_PROACTIVE_PARTNER_SKILL_PATH,
  BOT_PROACTIVE_PARTNER_SKILL_TEXT,
  BOT_PROACTIVITY_MEMORY_PATH,
  BOT_PROACTIVITY_MEMORY_SEED,
  BOT_SOUL_PROACTIVITY_SECTION,
  withDefaultProactivitySection
} from '../../shared/bots/bot-proactive-partner-defaults'
import { proposalSoul } from '../../shared/bots/bot-proposal'
import { templateBotFolderName } from '../../shared/bots/bot-template-view'
import { BotController } from './bot-controller'
import {
  assertBotOwnsHome,
  botsRootFolder,
  isBotsProjectGroup,
  localBotHomeFilesystem as fs,
  writeBotHome
} from './bot-home'
import { connectorStateFolder } from './profile-state-root'

function makeBot(overrides: Partial<Bot> = {}): Bot {
  return {
    id: 'bot-1',
    name: 'Reviewer',
    hostId: 'local',
    folder: 'reviewer',
    folderWorkspaceId: 'fw-1',
    agent: 'claude',
    avatar: null,
    paused: false,
    permissionMode: 'ask',
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    chatSessionId: null,
    linear: null,
    github: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

describe('bot home', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'orca-bot-home-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('writes the soul, memory and agent pointer files', async () => {
    const folder = join(root, 'reviewer')
    await writeBotHome(fs, folder, makeBot())

    expect((await readdir(folder)).sort()).toEqual([
      'AGENTS.md',
      'CLAUDE.md',
      'MEMORY.md',
      'SOUL.md',
      'bot.json',
      'memory',
      'skills'
    ])
    expect(await readFile(join(folder, 'CLAUDE.md'), 'utf8')).toBe('@AGENTS.md\n')
    expect(await readFile(join(folder, 'AGENTS.md'), 'utf8')).toContain('You are Reviewer')
    expect(await readFile(join(folder, 'SOUL.md'), 'utf8')).toContain(BOT_SOUL_PROACTIVITY_SECTION)
    expect(await readFile(join(folder, ...BOT_PROACTIVITY_MEMORY_PATH.split('/')), 'utf8')).toBe(
      BOT_PROACTIVITY_MEMORY_SEED
    )
    expect(
      await readFile(join(folder, ...BOT_PROACTIVE_PARTNER_SKILL_PATH.split('/')), 'utf8')
    ).toBe(BOT_PROACTIVE_PARTNER_SKILL_TEXT)
    if (process.platform !== 'win32') {
      const skillFileStat = await stat(join(folder, ...BOT_PROACTIVE_PARTNER_SKILL_PATH.split('/')))
      const skillDirStat = await stat(join(folder, 'skills', 'proactive-partner'))
      expect(skillFileStat.mode & 0o444).toBe(0o444)
      expect(skillDirStat.mode & 0o555).toBe(0o555)
    }
    expect(JSON.parse(await readFile(join(folder, 'bot.json'), 'utf8'))).toEqual({
      id: 'bot-1',
      name: 'Reviewer',
      agent: 'claude',
      avatar: null,
      members: []
    })
  })

  it('keeps the user’s soul, memory, and proactive-partner files and rewrites only what Orca owns', async () => {
    const folder = join(root, 'reviewer')
    await writeBotHome(fs, folder, makeBot())
    await writeFile(join(folder, 'SOUL.md'), 'Terse and kind.\n')
    await writeFile(join(folder, 'MEMORY.md'), '- 2026-10-27 prefers small PRs\n')
    await writeFile(join(folder, 'memory', 'repos.md'), 'notes\n')
    await writeFile(join(folder, 'memory', 'proactivity.md'), 'custom proactivity settings\n')
    await writeFile(
      join(folder, 'skills', 'proactive-partner', 'SKILL.md'),
      'custom proactive skill\n'
    )
    await writeFile(join(folder, 'AGENTS.md'), 'hand edit\n')

    await writeBotHome(fs, folder, makeBot({ name: 'Critic', agent: 'codex' }))

    expect(await readFile(join(folder, 'SOUL.md'), 'utf8')).toBe('Terse and kind.\n')
    expect(await readFile(join(folder, 'MEMORY.md'), 'utf8')).toBe(
      '- 2026-10-27 prefers small PRs\n'
    )
    expect(await readFile(join(folder, 'memory', 'repos.md'), 'utf8')).toBe('notes\n')
    expect(await readFile(join(folder, 'memory', 'proactivity.md'), 'utf8')).toBe(
      'custom proactivity settings\n'
    )
    expect(await readFile(join(folder, 'skills', 'proactive-partner', 'SKILL.md'), 'utf8')).toBe(
      'custom proactive skill\n'
    )
    expect(await readFile(join(folder, 'AGENTS.md'), 'utf8')).toContain('You are Critic')
    expect(JSON.parse(await readFile(join(folder, 'bot.json'), 'utf8')).agent).toBe('codex')
  })

  it('appends ## Proactivity to provided SOUL.md once and never duplicates an existing section', async () => {
    const customSoul = '# Helper\n\nHelps with triage.\n'
    const folder = join(root, 'helper')
    await writeBotHome(fs, folder, makeBot({ id: 'bot-helper', name: 'Helper' }), customSoul)
    const written = await readFile(join(folder, 'SOUL.md'), 'utf8')
    expect(written).toBe(`${customSoul}\n${BOT_SOUL_PROACTIVITY_SECTION}\n`)

    const existingProactivitySoul =
      '# Custom\n\nCustom bot.\n\n## Proactivity\n\nOwner custom proactivity rules.\n'
    expect(withDefaultProactivitySection(existingProactivitySoul)).toBe(existingProactivitySoul)
    const customFolder = join(root, 'custom')
    await writeBotHome(
      fs,
      customFolder,
      makeBot({ id: 'bot-custom', name: 'Custom' }),
      existingProactivitySoul
    )
    expect(await readFile(join(customFolder, 'SOUL.md'), 'utf8')).toBe(existingProactivitySoul)

    const proposed = proposalSoul('Triage', { purpose: 'Watches new issues' })
    expect(proposed.match(/^## Proactivity$/gm)).toHaveLength(1)
  })

  it('scaffolds proactive-partner defaults on BotController.create without creating evening nudge automations', async () => {
    const savedBots: Bot[] = []
    const projectGroups: { id: string; name: string; parentPath: string; createdFrom: string }[] =
      []
    const createAutomationSpy = vi.fn()
    const controller = new BotController({
      getStore: () =>
        ({
          getBots: () => [...savedBots],
          saveBot: (...entries: Bot[]) => {
            for (const entry of entries) {
              const index = savedBots.findIndex((existing) => existing.id === entry.id)
              if (index !== -1) {
                savedBots[index] = entry
              } else {
                savedBots.push(entry)
              }
            }
          },
          removeBot: (entry: Bot) => {
            const index = savedBots.findIndex((existing) => existing.id === entry.id)
            if (index !== -1) {
              savedBots.splice(index, 1)
            }
          },
          getProjectGroups: () => [...projectGroups],
          createProjectGroup: (input: {
            name: string
            parentPath: string
            createdFrom: string
          }) => {
            const group = { id: `pg-${projectGroups.length + 1}`, ...input }
            projectGroups.push(group)
            return group
          },
          getFolderWorkspaces: () => [],
          updateFolderWorkspace: () => {},
          createAutomation: createAutomationSpy
        }) as unknown as ReturnType<ConstructorParameters<typeof BotController>[0]['getStore']>,
      notifyBotsWritten: () => {},
      createFolderWorkspace: async (input) =>
        ({ id: 'fw-created', ...input }) as unknown as Awaited<
          ReturnType<ConstructorParameters<typeof BotController>[0]['createFolderWorkspace']>
        >,
      deleteFolderWorkspace: async () => {},
      deleteBotAutomations: async () => {},
      botsRoot: () => root,
      slackIconsRoot: () => join(root, 'slack-icons'),
      filesystem: fs
    })

    const bot = await controller.create({ name: 'Scout', seed: { purpose: 'Watches builds' } })
    const home = join(root, bot.folder)

    expect(await readFile(join(home, 'SOUL.md'), 'utf8')).toContain(BOT_SOUL_PROACTIVITY_SECTION)
    expect(await readFile(join(home, ...BOT_PROACTIVITY_MEMORY_PATH.split('/')), 'utf8')).toBe(
      BOT_PROACTIVITY_MEMORY_SEED
    )
    expect(await readFile(join(home, ...BOT_PROACTIVE_PARTNER_SKILL_PATH.split('/')), 'utf8')).toBe(
      BOT_PROACTIVE_PARTNER_SKILL_TEXT
    )
    expect(createAutomationSpy).not.toHaveBeenCalled()
  })

  it('refuses only a home another bot owns', async () => {
    const folder = join(root, 'reviewer')
    await writeBotHome(fs, folder, makeBot())
    await expect(assertBotOwnsHome(fs, folder, 'bot-1')).resolves.toBeUndefined()
    await expect(assertBotOwnsHome(fs, join(root, 'missing'), 'bot-2')).resolves.toBeUndefined()
    await expect(writeBotHome(fs, folder, makeBot({ id: 'bot-2' }))).rejects.toThrow(
      'bot_folder_not_owned'
    )
  })

  it('reserves a folder once', async () => {
    const folder = join(root, 'bots', 'reviewer')
    expect(await fs.reserveDirectory(folder)).toBe(true)
    expect(await fs.reserveDirectory(folder)).toBe(false)
  })
})

describe('bot folder names', () => {
  it.each([
    ['Reviewer', 'reviewer'],
    ['PR Reviewer (Jane)', 'pr-reviewer-jane'],
    ['Café bot', 'cafe-bot'],
    ['João', 'joao'],
    ['Revisão de PRs', 'revisao-de-prs'],
    ['日本語', 'bot'],
    ['con', 'con-bot'],
    ['LPT1', 'lpt1-bot']
  ])('%s → %s', (name, folder) => {
    expect(botFolderName(name)).toBe(folder)
  })

  it("files a template's bot under the template's English name while it keeps the proposed name", () => {
    const folder = (botName: string) =>
      templateBotFolderName(botName, { name: 'Pull request review' }, 'PR 리뷰')
    expect(folder('PR 리뷰')).toBe('pull-request-review')
    expect(folder('PR 리뷰 2')).toBe('pull-request-review-2')
    expect(folder('우리 팀 PR 리뷰')).toBe('pr')
    expect(folder('Straße')).toBe('stra-e')
  })

  it('caps long names without a trailing dash', () => {
    const folder = botFolderName(`${'a'.repeat(39)} tail`)
    expect(folder).toBe('a'.repeat(39))
  })

  it.each(['Orca', 'orca-dev'])('keeps the %s profile on ~/.orca/bots', (profile) => {
    const appData = join('home', 'me', 'Library', 'Application Support')
    const home = join('home', 'me')
    expect(botsRootFolder({ userData: join(appData, profile), appData, home })).toBe(
      join('home', 'me', '.orca', 'bots')
    )
  })

  it.each([
    ['orcad under XDG_DATA_HOME', join('home', 'me', '.local', 'share', 'Orca')],
    ['a shared-home server', join('home', 'me', '.orca-0a1b2c3d')]
  ])('keeps %s on ~/.orca/bots', (_label, userData) => {
    const paths = {
      userData,
      appData: join('home', 'me', '.config'),
      home: join('home', 'me'),
      xdgDataHome: join('home', 'me', '.local', 'share')
    }
    expect(botsRootFolder(paths)).toBe(join('home', 'me', '.orca', 'bots'))
  })

  it('keeps an isolated data folder out of ~/.orca', () => {
    const paths = {
      userData: join('tmp', 'review617', 'profile'),
      appData: join('home', 'me', 'Library', 'Application Support'),
      home: join('home', 'me')
    }
    expect(botsRootFolder(paths)).toBe(join('tmp', 'review617', 'profile', 'bots'))
  })

  it.each([
    ['Orca desktop', join('home', 'me', 'Library', 'Application Support', 'Orca')],
    ['orca-dev', join('home', 'me', 'Library', 'Application Support', 'orca-dev')],
    ['default ~/.orca', join('home', 'me', '.orca')],
    ['orcad under XDG_DATA_HOME', join('home', 'me', '.local', 'share', 'Orca')],
    ['a shared-home server', join('home', 'me', '.orca-0a1b2c3d')]
  ])('keeps connector folders for %s under ~/.orca', (_label, userData) => {
    const envPaths = {
      appData: join('home', 'me', 'Library', 'Application Support'),
      home: join('home', 'me'),
      xdgDataHome: join('home', 'me', '.local', 'share')
    }
    expect(connectorStateFolder('telegram', userData, envPaths)).toBe(
      join('home', 'me', '.orca', 'telegram')
    )
    expect(connectorStateFolder('lark', userData, envPaths)).toBe(
      join('home', 'me', '.orca', 'lark')
    )
  })

  it('isolates connector folders under <userData> for non-standard profiles', () => {
    const userData = join('tmp', 'sandbox-profile', 'user-data')
    const envPaths = {
      appData: join('home', 'me', 'Library', 'Application Support'),
      home: join('home', 'me')
    }
    expect(connectorStateFolder('telegram', userData, envPaths)).toBe(join(userData, 'telegram'))
    expect(connectorStateFolder('lark', userData, envPaths)).toBe(join(userData, 'lark'))
  })

  it('names only the local bots root group as the Bots group', () => {
    const root = join('home', 'me', '.orca', 'bots')
    expect(isBotsProjectGroup({ parentPath: root, connectionId: null }, root)).toBe(true)
    expect(isBotsProjectGroup({ parentPath: root, connectionId: 'ssh-1' }, root)).toBe(false)
    expect(isBotsProjectGroup({ parentPath: join('home', 'me'), connectionId: null }, root)).toBe(
      false
    )
  })
})
