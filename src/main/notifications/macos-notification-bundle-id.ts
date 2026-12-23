import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const MACOS_PACKAGED_BUNDLE_ID = 'com.stablyai.orca'

const CF_BUNDLE_ID_PATTERN =
  /<key>\s*CFBundleIdentifier\s*<\/key>\s*<string>\s*([^<\s][^<]*?)\s*<\/string>/

let cachedBundleIdPromise: Promise<string> | undefined

export function readMacosBundleIdFromInfoPlist(plistXml: string): string | null {
  const match = CF_BUNDLE_ID_PATTERN.exec(plistXml)
  const bundleId = match?.[1]?.trim()
  return bundleId && bundleId.length > 0 ? bundleId : null
}

export async function resolveMacosNotificationBundleId(options?: {
  env?: NodeJS.ProcessEnv
  platform?: NodeJS.Platform
  execPath?: string
  readPlist?: (filePath: string) => Promise<string>
}): Promise<string> {
  const envBundleId = (options?.env ?? process.env).ORCA_DEV_MACOS_BUNDLE_ID?.trim()
  if (envBundleId) {
    return envBundleId
  }
  const platform = options?.platform ?? process.platform
  if (platform !== 'darwin') {
    return MACOS_PACKAGED_BUNDLE_ID
  }
  const execPath = options?.execPath ?? process.execPath
  const readPlist = options?.readPlist ?? ((filePath: string) => readFile(filePath, 'utf8'))
  try {
    // Contents/MacOS/<Executable> -> Contents/Info.plist
    const plistPath = resolve(dirname(execPath), '..', 'Info.plist')
    const bundleId = readMacosBundleIdFromInfoPlist(await readPlist(plistPath))
    if (bundleId) {
      return bundleId
    }
  } catch {
    // Missing or unreadable Info.plist falls back to the packaged identifier.
  }
  return MACOS_PACKAGED_BUNDLE_ID
}

// Dev launches export ORCA_DEV_MACOS_BUNDLE_ID; packaged macOS builds carry their CFBundleIdentifier in Info.plist.
export function getMacosNotificationBundleId(): Promise<string> {
  const envBundleId = process.env.ORCA_DEV_MACOS_BUNDLE_ID?.trim()
  if (envBundleId) {
    return Promise.resolve(envBundleId)
  }
  cachedBundleIdPromise ??= resolveMacosNotificationBundleId()
  return cachedBundleIdPromise
}
