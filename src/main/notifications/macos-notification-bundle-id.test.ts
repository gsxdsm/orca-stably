import { describe, expect, it } from 'vitest'
import {
  readMacosBundleIdFromInfoPlist,
  resolveMacosNotificationBundleId
} from './macos-notification-bundle-id'

const SAMPLE_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key>
  <string>Orca Dev</string>
  <key>CFBundleIdentifier</key>
  <string>com.gsxdsm.orca.dev</string>
</dict>
</plist>
`

describe('readMacosBundleIdFromInfoPlist', () => {
  it('extracts CFBundleIdentifier from XML Info.plist', () => {
    expect(readMacosBundleIdFromInfoPlist(SAMPLE_PLIST)).toBe('com.gsxdsm.orca.dev')
  })

  it('returns null when CFBundleIdentifier is missing or empty', () => {
    expect(readMacosBundleIdFromInfoPlist('<plist><dict></dict></plist>')).toBeNull()
    expect(
      readMacosBundleIdFromInfoPlist(
        '<plist><dict><key>CFBundleIdentifier</key><string>   </string></dict></plist>'
      )
    ).toBeNull()
  })
})

describe('resolveMacosNotificationBundleId', () => {
  it('prefers ORCA_DEV_MACOS_BUNDLE_ID over Info.plist', async () => {
    await expect(
      resolveMacosNotificationBundleId({
        env: { ORCA_DEV_MACOS_BUNDLE_ID: 'com.stablyai.orca.dev' },
        platform: 'darwin',
        execPath: '/Applications/Orca Dev.app/Contents/MacOS/Orca Dev',
        readPlist: async () => SAMPLE_PLIST
      })
    ).resolves.toBe('com.stablyai.orca.dev')
  })

  it('reads CFBundleIdentifier from the running app bundle Info.plist on macOS', async () => {
    let requestedPath = ''
    await expect(
      resolveMacosNotificationBundleId({
        env: {},
        platform: 'darwin',
        execPath: '/Applications/Orca Dev.app/Contents/MacOS/Orca Dev',
        readPlist: async (filePath) => {
          requestedPath = filePath
          return SAMPLE_PLIST
        }
      })
    ).resolves.toBe('com.gsxdsm.orca.dev')
    expect(requestedPath).toBe('/Applications/Orca Dev.app/Contents/Info.plist')
  })

  it('falls back to com.stablyai.orca when Info.plist is unreadable or non-darwin', async () => {
    await expect(
      resolveMacosNotificationBundleId({
        env: {},
        platform: 'darwin',
        execPath: '/Applications/Orca.app/Contents/MacOS/Orca',
        readPlist: async () => {
          throw new Error('ENOENT')
        }
      })
    ).resolves.toBe('com.stablyai.orca')

    await expect(
      resolveMacosNotificationBundleId({
        env: {},
        platform: 'linux',
        execPath: '/usr/bin/orca',
        readPlist: async () => SAMPLE_PLIST
      })
    ).resolves.toBe('com.stablyai.orca')
  })
})
