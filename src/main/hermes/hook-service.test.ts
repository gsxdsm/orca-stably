import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { SFTPWrapper } from 'ssh2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parse } from 'yaml'

import { HermesHookService } from './hook-service'
import { hermesLaunchNeedsPlugin } from './hermes-arguments-profile'
import { HERMES_PLUGIN_MARKER, HERMES_PLUGIN_NAME } from './hermes-managed-plugin-source'
import { publishHermesSessionToolEnv } from './hermes-session-tool-env'

function createMemorySftp(
  files: Map<string, string>,
  hooks?: { onWriteFile?: (path: string) => void; failReaddir?: (path: string) => Error | null }
): SFTPWrapper {
  const enoent = (path: string): Error & { code: number } =>
    Object.assign(new Error(`ENOENT: ${path}`), { code: 2 })

  const sftp = {
    readFile(path: string, _encoding: unknown, cb: (err: Error | null, data?: string) => void) {
      const value = files.get(path)
      if (value === undefined) {
        cb(enoent(path))
        return
      }
      cb(null, value)
    },
    writeFile(path: string, content: string, _options: unknown, cb: (err: Error | null) => void) {
      files.set(path, content)
      hooks?.onWriteFile?.(path)
      cb(null)
    },
    stat(
      path: string,
      cb: (err: Error | null, stats?: { mode: number; isDirectory: () => boolean }) => void
    ) {
      if (files.has(path)) {
        cb(null, { mode: 0o100600, isDirectory: () => false })
        return
      }
      const prefix = path.endsWith('/') ? path : `${path}/`
      if (path === '/' || [...files.keys()].some((key) => key.startsWith(prefix))) {
        cb(null, { mode: 0o040755, isDirectory: () => true })
        return
      }
      cb(enoent(path))
    },
    lstat(
      path: string,
      cb: (err: Error | null, stats?: { isSymbolicLink: () => boolean }) => void
    ) {
      const prefix = path.endsWith('/') ? path : `${path}/`
      if (files.has(path) || [...files.keys()].some((key) => key.startsWith(prefix))) {
        cb(null, { isSymbolicLink: () => false })
        return
      }
      cb(enoent(path))
    },
    ext_openssh_rename(src: string, dst: string, cb: (err: Error | null) => void) {
      const value = files.get(src)
      if (value === undefined) {
        cb(enoent(src))
        return
      }
      files.delete(src)
      files.set(dst, value)
      cb(null)
    },
    rename(src: string, dst: string, cb: (err: Error | null) => void) {
      sftp.ext_openssh_rename(src, dst, cb)
    },
    unlink(path: string, cb: (err: Error | null) => void) {
      if (!files.delete(path)) {
        cb(enoent(path))
        return
      }
      cb(null)
    },
    chmod(_path: string, _mode: number, cb: (err: Error | null) => void) {
      cb(null)
    },
    readdir(path: string, cb: (err: Error | null, entries?: { filename: string }[]) => void) {
      const failure = hooks?.failReaddir?.(path)
      if (failure) {
        cb(failure)
        return
      }
      const prefix = path.endsWith('/') ? path : `${path}/`
      const names = new Set<string>()
      for (const key of files.keys()) {
        if (!key.startsWith(prefix)) {
          continue
        }
        const rest = key.slice(prefix.length)
        const first = rest.split('/')[0]
        if (first) {
          names.add(first)
        }
      }
      if (names.size === 0) {
        cb(enoent(path))
        return
      }
      cb(
        null,
        [...names].map((filename) => ({ filename }))
      )
    },
    mkdir(_path: string, cb: (err: Error | null) => void) {
      cb(null)
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: in-memory test double implements every SFTPWrapper method used by remote hook installation
  return sftp as unknown as SFTPWrapper
}

describe('HermesHookService', () => {
  const originalHermesHome = process.env.HERMES_HOME
  const tempDirs: string[] = []

  const makeTempHome = (): string => {
    const dir = mkdtempSync(join(tmpdir(), 'orca-hermes-hook-'))
    tempDirs.push(dir)
    process.env.HERMES_HOME = dir
    return dir
  }

  afterEach(() => {
    if (originalHermesHome === undefined) {
      delete process.env.HERMES_HOME
    } else {
      process.env.HERMES_HOME = originalHermesHome
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.each(['__init__.py', 'plugin.yaml'])(
    'preserves an existing unmanaged local %s instead of overwriting it',
    async (fileName) => {
      const home = makeTempHome()
      const configPath = join(home, 'config.yaml')
      const pluginDir = join(home, 'plugins', HERMES_PLUGIN_NAME)
      const originalConfig = 'plugins:\nmodel: "001"\n'
      const userContent = '# user-owned plugin file\n'
      mkdirSync(pluginDir, { recursive: true })
      writeFileSync(configPath, originalConfig, 'utf-8')
      writeFileSync(join(pluginDir, fileName), userContent, 'utf-8')

      const service = new HermesHookService()
      const status = await service.install()

      expect(status.state).toBe('partial')
      expect(status.managedHooksPresent).toBe(false)
      expect(status.detail).toContain('not Orca-managed')
      expect(readFileSync(join(pluginDir, fileName), 'utf-8')).toBe(userContent)
      const sibling = fileName === '__init__.py' ? 'plugin.yaml' : '__init__.py'
      expect(existsSync(join(pluginDir, sibling))).toBe(false)
      expect(readFileSync(configPath, 'utf-8')).toBe(originalConfig)
    }
  )

  it("covers the active profile a bot runs, and leaves other profiles' choices alone", async () => {
    const root = makeTempHome()
    const profile = (name: string) => join(root, 'profiles', name)
    const userInit = '# user-owned plugin\n'
    const disabled = `plugins:\n  enabled: [${HERMES_PLUGIN_NAME}]\n  disabled: [${HERMES_PLUGIN_NAME}]\n`
    for (const name of ['soros', 'other', 'off', 'mine']) {
      mkdirSync(profile(name), { recursive: true })
    }
    writeFileSync(join(root, 'active_profile'), '\uFEFFsoros\r\n')
    writeFileSync(join(profile('soros'), 'config.yaml'), 'model: x\n')
    const service = new HermesHookService()
    const bot = () =>
      publishHermesSessionToolEnv({
        env: { HERMES_HOME: root },
        providerSessionId: 'local-abc',
        values: {},
        live: () => true,
        mustReach: true,
        agentVersion: '0.23.0'
      })

    const readSorosFiles = () =>
      [
        join(profile('soros'), 'config.yaml'),
        join(profile('soros'), 'plugins', HERMES_PLUGIN_NAME, '__init__.py')
      ].map((path) => readFileSync(path, 'utf-8'))

    await service.install()
    const files = readSorosFiles()
    expect(parse(files[0])).toMatchObject({
      model: 'x',
      plugins: { enabled: [HERMES_PLUGIN_NAME] },
      terminal: { client_env_passthrough: expect.arrayContaining(['ORCA_AGENT_PANE']) }
    })
    // Past the hooks check, the bot stops only on this Hermes being too old.
    await expect(bot()).rejects.toMatchObject({ installation: { minimumVersion: '0.23.1' } })
    await service.install()
    expect(readSorosFiles()).toEqual(files)
    expect(existsSync(join(profile('other'), 'plugins'))).toBe(false)

    service.remove()
    expect(existsSync(join(profile('soros'), 'plugins', HERMES_PLUGIN_NAME))).toBe(false)
    await expect(bot()).rejects.toMatchObject({ reason: 'botToolsNeedStatusHooks' })

    // A user's own plugin or their disable in the active profile is kept.
    writeFileSync(join(root, 'active_profile'), 'mine')
    mkdirSync(join(profile('mine'), 'plugins', HERMES_PLUGIN_NAME), { recursive: true })
    writeFileSync(join(profile('mine'), 'plugins', HERMES_PLUGIN_NAME, '__init__.py'), userInit)
    await service.install()
    expect(
      readFileSync(join(profile('mine'), 'plugins', HERMES_PLUGIN_NAME, '__init__.py'), 'utf-8')
    ).toBe(userInit)
    expect(existsSync(join(profile('mine'), 'config.yaml'))).toBe(false)
    writeFileSync(join(root, 'active_profile'), 'off')
    writeFileSync(join(profile('off'), 'config.yaml'), disabled)
    await service.install()
    expect(readFileSync(join(profile('off'), 'config.yaml'), 'utf-8')).toBe(disabled)
    expect(existsSync(join(profile('off'), 'plugins'))).toBe(false)
  })

  it('covers the profile the Hermes Arguments run, and only a live one', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = makeTempHome()
    const profile = (name: string) => join(root, 'profiles', name)
    for (const name of ['work', 'ghost']) {
      mkdirSync(profile(name), { recursive: true })
    }
    writeFileSync(join(profile('work'), 'config.yaml'), 'model: x\n')
    const installWith = (args: string) =>
      new HermesHookService().install({ launchSettings: { agentDefaultArgs: { hermes: args } } })
    const plugin = (name: string) => join(profile(name), 'plugins', HERMES_PLUGIN_NAME)

    await installWith('--yolo -p work')
    const files = [join(profile('work'), 'config.yaml'), join(plugin('work'), '__init__.py')].map(
      (path) => readFileSync(path, 'utf-8')
    )
    expect(parse(files[0])).toMatchObject({ plugins: { enabled: [HERMES_PLUGIN_NAME] } })
    // A second pass, and one after the Arguments move on, keeps the copy as it is.
    await installWith('--yolo -p work')
    await installWith('')
    expect(
      [join(profile('work'), 'config.yaml'), join(plugin('work'), '__init__.py')].map((path) =>
        readFileSync(path, 'utf-8')
      )
    ).toEqual(files)

    // Hermes would refuse these, so Orca writes nothing for them.
    for (const args of ['-p ghost', '-p missing', '-p "Bad Name"', '-p "']) {
      await installWith(args)
    }
    expect(existsSync(join(profile('ghost'), 'plugins'))).toBe(false)
    expect(existsSync(join(profile('ghost'), 'config.yaml'))).toBe(false)
    expect(existsSync(profile('missing'))).toBe(false)

    new HermesHookService().remove()
    expect(existsSync(plugin('work'))).toBe(false)
    warn.mockRestore()
  })

  it("covers the sibling profile the Arguments run from a HERMES_HOME pinned to a profile, not the root's sticky one", async () => {
    const root = makeTempHome()
    const profile = (name: string) => join(root, 'profiles', name)
    const plugin = (name: string) => join(profile(name), 'plugins', HERMES_PLUGIN_NAME)
    for (const name of ['sticky', 'work', 'other']) {
      mkdirSync(profile(name), { recursive: true })
      writeFileSync(join(profile(name), 'config.yaml'), 'model: x\n')
    }
    writeFileSync(join(root, 'active_profile'), 'other\n')
    process.env.HERMES_HOME = profile('sticky')
    const launchSettings = { agentDefaultArgs: { hermes: '-p work' } }

    await new HermesHookService().install({ launchSettings })

    expect(parse(readFileSync(join(profile('work'), 'config.yaml'), 'utf-8'))).toMatchObject({
      plugins: { enabled: [HERMES_PLUGIN_NAME] }
    })
    expect(readFileSync(join(plugin('work'), '__init__.py'), 'utf-8')).toContain(
      HERMES_PLUGIN_MARKER
    )
    expect(existsSync(join(profile('sticky'), 'profiles'))).toBe(false)
    expect(existsSync(plugin('other'))).toBe(false)

    new HermesHookService().remove({ launchSettings })
    expect(existsSync(plugin('work'))).toBe(false)
    expect(existsSync(plugin('sticky'))).toBe(false)
  })

  it("covers the Hermes root the agent's own launch env pins, and removes those copies under the same settings", async () => {
    const processHome = makeTempHome()
    const pinnedRoot = makeTempHome()
    process.env.HERMES_HOME = processHome
    const work = join(pinnedRoot, 'profiles', 'work')
    mkdirSync(work, { recursive: true })
    writeFileSync(join(work, 'config.yaml'), 'model: x\n')
    const launchSettings = {
      agentDefaultArgs: { hermes: '-p work' },
      agentDefaultEnv: { hermes: { HERMES_HOME: pinnedRoot } }
    }
    const homes = [processHome, pinnedRoot, work]
    const readHomes = () =>
      homes.flatMap((home) =>
        [join(home, 'config.yaml'), join(home, 'plugins', HERMES_PLUGIN_NAME, '__init__.py')].map(
          (path) => readFileSync(path, 'utf-8')
        )
      )

    await new HermesHookService().install({ launchSettings })
    const files = readHomes()
    for (const home of homes) {
      expect(parse(readFileSync(join(home, 'config.yaml'), 'utf-8'))).toMatchObject({
        plugins: { enabled: [HERMES_PLUGIN_NAME] }
      })
    }
    await new HermesHookService().install({ launchSettings })
    expect(readHomes()).toEqual(files)

    new HermesHookService().remove({ launchSettings })
    for (const home of homes) {
      expect(existsSync(join(home, 'plugins', HERMES_PLUGIN_NAME))).toBe(false)
      expect(
        parse(readFileSync(join(home, 'config.yaml'), 'utf-8'))?.plugins?.enabled ?? []
      ).not.toContain(HERMES_PLUGIN_NAME)
    }
  })

  it('creates nothing where the launch env pins a Hermes home that does not exist', async () => {
    const processHome = makeTempHome()
    const missing = join(processHome, 'missing-hermes')
    await new HermesHookService().install({
      launchSettings: { agentDefaultEnv: { hermes: { HERMES_HOME: missing } } }
    })
    expect(existsSync(join(processHome, 'plugins', HERMES_PLUGIN_NAME))).toBe(true)
    expect(existsSync(missing)).toBe(false)
  })

  it('syncs and removes orca-status in routed HERMES_HOME directories from model route sources and routes', async () => {
    const processHome = makeTempHome()
    const sourceHome = makeTempHome()
    const routeHome = makeTempHome()
    const otherAgentHome = makeTempHome()
    const missingHome = join(processHome, 'missing-routed-hermes')
    process.env.HERMES_HOME = processHome

    const sourceActiveProfile = join(sourceHome, 'profiles', 'omni')
    mkdirSync(sourceActiveProfile, { recursive: true })
    writeFileSync(join(sourceHome, 'active_profile'), 'omni\n')
    writeFileSync(join(sourceActiveProfile, 'config.yaml'), 'model: omni\n')
    writeFileSync(join(routeHome, 'config.yaml'), 'model: local\n')

    const launchSettings = {
      agentModelRouteSources: [
        {
          id: 'omniroute',
          label: 'OmniRoute',
          baseUrl: 'http://127.0.0.1:20128/v1',
          agents: ['hermes' as const],
          command: 'omniroute-hermes',
          env: { HERMES_HOME: sourceHome }
        },
        {
          id: 'claude-only',
          label: 'Claude Only',
          baseUrl: 'http://127.0.0.1:20129/v1',
          agents: ['claude' as const],
          command: 'omniroute-claude',
          env: { HERMES_HOME: otherAgentHome }
        },
        {
          id: 'missing',
          label: 'Missing',
          baseUrl: 'http://127.0.0.1:20130/v1',
          agents: ['hermes' as const],
          command: 'missing-hermes',
          env: { HERMES_HOME: missingHome }
        }
      ],
      agentModelRoutes: {
        hermes: [
          {
            model: 'local/qwen',
            label: 'Qwen',
            command: 'local-hermes',
            env: { HERMES_HOME: routeHome }
          }
        ]
      }
    }

    expect(hermesLaunchNeedsPlugin({}, { ...launchSettings, agentStatusHooksEnabled: true })).toBe(
      true
    )
    expect(hermesLaunchNeedsPlugin({}, { ...launchSettings, agentStatusHooksEnabled: false })).toBe(
      false
    )
    expect(
      hermesLaunchNeedsPlugin(launchSettings, { ...launchSettings, agentStatusHooksEnabled: true })
    ).toBe(false)

    await new HermesHookService().install({ launchSettings })

    for (const home of [processHome, sourceActiveProfile, routeHome]) {
      expect(parse(readFileSync(join(home, 'config.yaml'), 'utf-8'))).toMatchObject({
        plugins: { enabled: [HERMES_PLUGIN_NAME] },
        terminal: { client_env_passthrough: expect.arrayContaining(['ORCA_AGENT_PANE']) }
      })
      expect(
        readFileSync(join(home, 'plugins', HERMES_PLUGIN_NAME, '__init__.py'), 'utf-8')
      ).toContain(HERMES_PLUGIN_MARKER)
    }
    expect(existsSync(join(sourceHome, 'plugins'))).toBe(false)
    expect(existsSync(join(otherAgentHome, 'plugins'))).toBe(false)
    expect(existsSync(missingHome)).toBe(false)

    new HermesHookService().remove({ launchSettings })
    for (const home of [processHome, sourceActiveProfile, routeHome]) {
      expect(existsSync(join(home, 'plugins', HERMES_PLUGIN_NAME))).toBe(false)
      expect(
        parse(readFileSync(join(home, 'config.yaml'), 'utf-8'))?.plugins?.enabled ?? []
      ).not.toContain(HERMES_PLUGIN_NAME)
    }
  })

  it('installs the plugin files into an active profile that already enables orca-status', async () => {
    const root = makeTempHome()
    const home = join(root, 'profiles', 'soros')
    const pluginDir = join(home, 'plugins', HERMES_PLUGIN_NAME)
    mkdirSync(home, { recursive: true })
    writeFileSync(join(root, 'active_profile'), 'soros\n')
    writeFileSync(join(home, 'config.yaml'), `plugins:\n  enabled: [${HERMES_PLUGIN_NAME}]\n`)

    await new HermesHookService().install()

    for (const fileName of ['__init__.py', 'plugin.yaml']) {
      expect(readFileSync(join(pluginDir, fileName), 'utf-8')).toContain(HERMES_PLUGIN_MARKER)
    }
    expect(parse(readFileSync(join(home, 'config.yaml'), 'utf-8'))).toMatchObject({
      plugins: { enabled: [HERMES_PLUGIN_NAME] },
      terminal: { client_env_passthrough: expect.arrayContaining(['ORCA_AGENT_PANE']) }
    })

    // A terminal section Orca cannot edit safely must not keep the plugin out.
    const anchored = join(root, 'profiles', 'anchored')
    const anchoredConfig = `plugins:\n  enabled: [${HERMES_PLUGIN_NAME}]\nterminal: &t\n  cwd: .\n`
    mkdirSync(anchored, { recursive: true })
    writeFileSync(join(anchored, 'config.yaml'), anchoredConfig)
    writeFileSync(join(root, 'active_profile'), 'anchored\n')
    await new HermesHookService().install()
    expect(
      readFileSync(join(anchored, 'plugins', HERMES_PLUGIN_NAME, '__init__.py'), 'utf-8')
    ).toContain(HERMES_PLUGIN_MARKER)
    expect(readFileSync(join(anchored, 'config.yaml'), 'utf-8')).toBe(anchoredConfig)
  })

  it('covers the active profile of a remote Hermes too', async () => {
    const profiles = '/home/user/.hermes/profiles'
    const files = new Map<string, string>([
      ['/home/user/.hermes/active_profile', 'Soros\n'],
      [`${profiles}/soros/config.yaml`, 'model: x\n'],
      [`${profiles}/other/config.yaml`, 'model: y\n']
    ])
    const service = new HermesHookService()

    const status = await service.installRemote(createMemorySftp(files), '/home/user')

    expect(status.state).toBe('installed')
    expect(parse(files.get(`${profiles}/soros/config.yaml`) ?? '')).toMatchObject({
      plugins: { enabled: [HERMES_PLUGIN_NAME] }
    })
    expect(files.get(`${profiles}/soros/plugins/${HERMES_PLUGIN_NAME}/__init__.py`)).toContain(
      HERMES_PLUGIN_MARKER
    )
    const firstPass = new Map(files)
    await expect(
      service.installRemote(createMemorySftp(files), '/home/user')
    ).resolves.toMatchObject({ state: 'installed' })
    expect(files).toEqual(firstPass)
    expect(files.get(`${profiles}/other/config.yaml`)).toBe('model: y\n')
    expect(files.has(`${profiles}/other/plugins/${HERMES_PLUGIN_NAME}/__init__.py`)).toBe(false)
  })

  it('preserves an existing unmanaged remote plugin file instead of overwriting it', async () => {
    const remoteHome = '/home/user'
    const configPath = `${remoteHome}/.hermes/config.yaml`
    const initPath = `${remoteHome}/.hermes/plugins/${HERMES_PLUGIN_NAME}/__init__.py`
    const originalConfig = 'plugins:\nmodel: "001"\n'
    const userInit = '# custom user plugin\n'
    const files = new Map<string, string>([
      [configPath, originalConfig],
      [initPath, userInit]
    ])

    const service = new HermesHookService()
    const status = await service.installRemote(createMemorySftp(files), remoteHome)

    expect(status.state).toBe('partial')
    expect(status.managedHooksPresent).toBe(false)
    expect(status.detail).toContain('not Orca-managed')
    expect(files.get(initPath)).toBe(userInit)
    expect(files.get(configPath)).toBe(originalConfig)
  })

  it('redoes remote config edits when config.yaml changes after the initial read', async () => {
    const remoteHome = '/home/user'
    const configPath = `${remoteHome}/.hermes/config.yaml`
    const files = new Map<string, string>([[configPath, 'plugins:\nmodel: "old"\n']])
    let injectedSave = false
    const sftp = createMemorySftp(files, {
      onWriteFile(path) {
        if (!injectedSave && path.includes('/plugins/')) {
          injectedSave = true
          files.set(configPath, 'plugins:\nmodel: "new"\n')
        }
      }
    })

    const service = new HermesHookService()
    const status = await service.installRemote(sftp, remoteHome)

    expect(status.state).toBe('installed')
    expect(injectedSave).toBe(true)
    expect(parse(files.get(configPath) ?? '')).toMatchObject({
      model: 'new',
      plugins: { enabled: expect.arrayContaining([HERMES_PLUGIN_NAME]) }
    })
  })

  it('installs and removes hooks across live local profiles with safety guards', async () => {
    const home = makeTempHome()
    const write = (rel: string, content: string): string => {
      const file = join(home, rel)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, content, 'utf-8')
      return file
    }
    const pluginPath = (profile: string, ...parts: string[]): string =>
      join(home, 'profiles', profile, 'plugins', HERMES_PLUGIN_NAME, ...parts)
    const readCfg = (file: string): unknown => parse(readFileSync(file, 'utf-8'))
    const muted = 'plugins:\n  disabled:\n    - orca-status\n'
    const customInit = '# user plugin\n'
    write('config.yaml', 'model: "root"\n')
    write('active_profile', 'active.v1\n')
    const live = [
      ['work', write('profiles/work/config.yaml', 'model: "work"\n'), 'work'],
      ['active.v1', write('profiles/active.v1/config.yaml', 'model: "active"\n'), 'active']
    ] as const
    const skipped = [
      ['muted', write('profiles/muted/config.yaml', muted), muted],
      ['gone', write('profiles/gone/config.yaml', 'model: "gone"\n'), 'model: "gone"\n']
    ] as const
    write('profiles/.deleted/gone', '')
    mkdirSync(join(home, 'profiles', 'empty'), { recursive: true })
    const customConfig = write('profiles/custom/config.yaml', 'model: "custom"\n')
    const customInitPath = write('profiles/custom/plugins/orca-status/__init__.py', customInit)

    const service = new HermesHookService()
    expect((await service.install()).state).toBe('installed')
    for (const [profile, cfgPath, model] of live) {
      expect(existsSync(pluginPath(profile, 'plugin.yaml'))).toBe(true)
      expect(existsSync(pluginPath(profile, '__init__.py'))).toBe(true)
      expect(readCfg(cfgPath)).toMatchObject({ model, plugins: { enabled: ['orca-status'] } })
    }
    for (const [profile, cfgPath, original] of skipped) {
      expect(readFileSync(cfgPath, 'utf-8')).toBe(original)
      expect(existsSync(pluginPath(profile))).toBe(false)
    }
    expect(existsSync(join(home, 'profiles', 'empty', 'config.yaml'))).toBe(false)
    expect(existsSync(pluginPath('empty'))).toBe(false)
    expect(readFileSync(customConfig, 'utf-8')).toBe('model: "custom"\n')
    expect(readFileSync(customInitPath, 'utf-8')).toBe(customInit)
    expect(existsSync(pluginPath('custom', 'plugin.yaml'))).toBe(false)

    expect(service.remove().state).toBe('not_installed')
    for (const [profile, cfgPath, model] of live) {
      expect(existsSync(pluginPath(profile))).toBe(false)
      expect(readCfg(cfgPath)).toMatchObject({ model, plugins: { enabled: [] } })
    }
    expect(readFileSync(customInitPath, 'utf-8')).toBe(customInit)
  })

  it('installs remote hooks across live profiles and fails closed on read errors', async () => {
    const hermesHome = '/home/user/.hermes'
    const cfg = (profile: string): string => `${hermesHome}/profiles/${profile}/config.yaml`
    const cfgObj = (m: Map<string, string>, p: string): unknown => parse(m.get(cfg(p)) ?? '')
    const pluginInit = (profile: string): string =>
      `${hermesHome}/profiles/${profile}/plugins/${HERMES_PLUGIN_NAME}/__init__.py`
    const files = new Map<string, string>([
      [`${hermesHome}/config.yaml`, 'model: "root"\n'],
      [cfg('work'), 'model: "work"\n'],
      [`${hermesHome}/profiles/envonly/.env`, 'HERMES_TEST=1\n'],
      [cfg('gone'), 'model: "gone"\n'],
      [`${hermesHome}/profiles/.deleted/gone`, ''],
      [`${hermesHome}/profiles/empty/.env/notes.txt`, 'not a profile\n']
    ])

    const service = new HermesHookService()
    const status = await service.installRemote(createMemorySftp(files), '/home/user')
    expect(status.state).toBe('installed')
    expect(files.has(pluginInit('work'))).toBe(true)
    expect(cfgObj(files, 'work')).toMatchObject({
      model: 'work',
      plugins: { enabled: ['orca-status'] }
    })
    expect(files.has(pluginInit('envonly'))).toBe(true)
    expect(cfgObj(files, 'envonly')).toMatchObject({ plugins: { enabled: ['orca-status'] } })
    expect(files.get(cfg('gone'))).toBe('model: "gone"\n')
    expect(files.has(pluginInit('gone'))).toBe(false)
    expect(files.has(cfg('empty'))).toBe(false)
    expect(files.has(pluginInit('empty'))).toBe(false)

    const denied = new Map<string, string>([
      [`${hermesHome}/config.yaml`, 'model: "root"\n'],
      [`${hermesHome}/active_profile`, 'primary\n'],
      [cfg('primary'), 'model: "primary"\n'],
      [cfg('other'), 'model: "other"\n']
    ])
    const deniedSftp = createMemorySftp(denied, {
      failReaddir: (path) =>
        path === `${hermesHome}/profiles/.deleted`
          ? Object.assign(new Error('EACCES'), { code: 3 })
          : null
    })
    expect((await service.installRemote(deniedSftp, '/home/user')).state).toBe('installed')
    expect(denied.has(pluginInit('primary'))).toBe(true)
    expect(cfgObj(denied, 'primary')).toMatchObject({ plugins: { enabled: ['orca-status'] } })
    expect(denied.has(pluginInit('other'))).toBe(false)
    expect(denied.get(cfg('other'))).toBe('model: "other"\n')
  })
})
