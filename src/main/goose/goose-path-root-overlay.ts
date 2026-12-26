import { copyFile, mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  gooseConfigDir,
  gooseDataDir,
  gooseStateDir,
  type GooseCustomProviderConfig
} from './goose-custom-provider-config'

const DIR_LINK_TYPE = process.platform === 'win32' ? 'junction' : 'dir'

async function linkDirIfExists(source: string, target: string): Promise<void> {
  try {
    await mkdir(source, { recursive: true })
  } catch {
    return
  }
  await symlink(source, target, DIR_LINK_TYPE)
}

async function linkOrCopyFile(source: string, target: string): Promise<void> {
  await (process.platform === 'win32' ? copyFile(source, target) : symlink(source, target, 'file'))
}

export async function createGoosePathRootOverlay(input: {
  env: Readonly<Record<string, string>>
  homePath: string
  provider: GooseCustomProviderConfig
  proxyBaseUrl: string
}): Promise<string> {
  const { env, homePath, provider, proxyBaseUrl } = input
  const overlayRoot = await mkdtemp(join(tmpdir(), 'orca-goose-effort-'))
  try {
    const configDir = gooseConfigDir(env, homePath)
    await linkDirIfExists(gooseDataDir(env, homePath), join(overlayRoot, 'data'))
    await linkDirIfExists(gooseStateDir(env, homePath), join(overlayRoot, 'state'))

    const agentsDir = join(homePath, '.agents')
    try {
      if ((await stat(agentsDir)).isDirectory()) {
        await symlink(agentsDir, join(overlayRoot, '.agents'), DIR_LINK_TYPE)
      }
    } catch {
      // Optional .agents directory may not exist.
    }

    const overlayConfig = join(overlayRoot, 'config')
    const overlayProviders = join(overlayConfig, 'custom_providers')
    await mkdir(overlayProviders, { recursive: true })

    for (const fileName of await readdir(configDir).catch(() => [])) {
      if (fileName === 'custom_providers') {
        continue
      }
      const source = join(configDir, fileName)
      const target = join(overlayConfig, fileName)
      const info = await stat(source).catch(() => null)
      if (!info) {
        continue
      }
      await (info.isDirectory()
        ? symlink(source, target, DIR_LINK_TYPE)
        : linkOrCopyFile(source, target))
    }

    const sourceProvidersDir = join(configDir, 'custom_providers')
    const targetFileName = `${provider.providerName}.json`
    for (const fileName of await readdir(sourceProvidersDir).catch(() => [])) {
      if (fileName === targetFileName) {
        continue
      }
      const source = join(sourceProvidersDir, fileName)
      const info = await stat(source).catch(() => null)
      if (info?.isFile()) {
        await linkOrCopyFile(source, join(overlayProviders, fileName))
      }
    }

    const rewritten = { ...provider.raw, base_url: proxyBaseUrl }
    await writeFile(join(overlayProviders, targetFileName), JSON.stringify(rewritten, null, 2), {
      encoding: 'utf8',
      mode: 0o600
    })
    return overlayRoot
  } catch (error) {
    await rm(overlayRoot, { recursive: true, force: true }).catch(() => undefined)
    throw error
  }
}
