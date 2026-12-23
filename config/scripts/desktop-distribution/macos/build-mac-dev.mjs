import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { prepareMacDevSources } from './prepare-mac-dev-sources.mjs'

const FORK_TEAM_ID = '6A5DP22787'
const MAC_DEV_BUNDLE_ID = 'com.gsxdsm.orca.dev'

function formatUtcMinuteStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}`
  )
}

function getDevBuildIdentity() {
  const packageJson = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  const baseVersion = String(packageJson.version || '').trim()
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(baseVersion)) {
    throw new Error(`Package version is not valid semver: ${baseVersion}`)
  }
  const rawCommit =
    process.env.ORCA_DEV_ARTIFACT_SHA?.trim() ||
    process.env.ORCA_BUILD_COMMIT?.trim() ||
    execFileSync('git', ['rev-parse', '--short=11', 'HEAD'], { encoding: 'utf8' }).trim()
  const commit = rawCommit.replace(/[^0-9A-Za-z-]/g, '').slice(0, 12)
  if (!commit) {
    throw new Error('Git commit identity is empty.')
  }
  const explicitVersion =
    process.env.ORCA_DEV_BUILD_VERSION?.trim() || process.env.ORCA_LOCAL_BUILD_VERSION?.trim()
  const suffix = `dev.${formatUtcMinuteStamp()}.${commit}`
  const version =
    explicitVersion ||
    (baseVersion.includes('-') ? `${baseVersion}.${suffix}` : `${baseVersion}-${suffix}`)
  return { commit, version }
}

function findDeveloperIdIdentity() {
  try {
    const output = execFileSync('security', ['find-identity', '-v', '-p', 'codesigning'], {
      encoding: 'utf8'
    })
    const teamRegex = new RegExp(`"([^"]*Developer ID Application:[^"]*\\(${FORK_TEAM_ID}\\))"`)
    return output.match(teamRegex)?.[1] ?? null
  } catch {
    return null
  }
}

function adhocSignMacApp(appPath, entitlementsPath) {
  const frameworksDir = join(appPath, 'Contents', 'Frameworks')
  if (existsSync(frameworksDir)) {
    for (const entry of readdirSync(frameworksDir)) {
      const fullPath = join(frameworksDir, entry)
      if (entry.endsWith('.framework')) {
        execFileSync('codesign', ['--force', '--deep', '--sign', '-', fullPath], {
          stdio: 'inherit'
        })
      } else if (entry.endsWith('.app')) {
        execFileSync(
          'codesign',
          ['--force', '--sign', '-', '--entitlements', entitlementsPath, fullPath],
          { stdio: 'inherit' }
        )
      }
    }
  }
  const notificationStatusHelper = join(appPath, 'Contents', 'MacOS', 'orca-notification-status')
  if (existsSync(notificationStatusHelper)) {
    execFileSync('codesign', ['--force', '--sign', '-', notificationStatusHelper], {
      stdio: 'inherit'
    })
  }
  execFileSync(
    'codesign',
    ['--force', '--sign', '-', '--entitlements', entitlementsPath, appPath],
    {
      stdio: 'inherit'
    }
  )
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' })
}

function packageAdhocArtifacts(appPath, distDir, sha) {
  const zipPath = join(distDir, `Orca-Dev-${sha}-arm64.zip`)
  const dmgPath = join(distDir, `Orca-Dev-${sha}-arm64.dmg`)
  rmSync(zipPath, { force: true })
  rmSync(dmgPath, { force: true })
  execFileSync('ditto', ['-c', '-k', '--keepParent', appPath, zipPath], { stdio: 'inherit' })

  const stageDir = mkdtempSync(join(tmpdir(), 'orca-dev-dmg-'))
  try {
    execFileSync('ditto', [appPath, join(stageDir, 'Orca Dev.app')], { stdio: 'inherit' })
    symlinkSync('/Applications', join(stageDir, 'Applications'))
    execFileSync(
      'hdiutil',
      ['create', '-volname', 'Orca Dev', '-srcfolder', stageDir, '-ov', '-format', 'UDZO', dmgPath],
      { stdio: 'inherit' }
    )
  } finally {
    rmSync(stageDir, { recursive: true, force: true })
  }
  console.log(`[build:mac:dev] zip=${zipPath}\n[build:mac:dev] dmg=${dmgPath}`)
}

async function buildDesktopAssets(pnpm) {
  const script = 'build:desktop:assets'
  const build = spawn(pnpm, ['run', script], { stdio: ['inherit', 'inherit', 'pipe'] })
  let mobileWebBuildIdMismatch = false
  const errors = createInterface({ input: build.stderr })
  errors.on('line', (line) => {
    console.error(line)
    if (
      /^\[verify-mobile-web-app-bundle\] (buildId is not reproducible:|.+ is stale: it carries buildId )/.test(
        line
      )
    ) {
      mobileWebBuildIdMismatch = true
    }
  })
  const [code, signal] = await once(build, 'close')
  if (code === 0) {
    return
  }
  if (signal || !mobileWebBuildIdMismatch) {
    throw new Error(`${script} failed (${signal ?? `exit ${code}`})`)
  }
  console.log('[build:mac:dev] mobile web build IDs differed, rebuilding and verifying once')
  execFileSync(pnpm, ['run', 'build:mobile-web'], { stdio: 'inherit' })
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const identity = getDevBuildIdentity()
  const devId = process.env.ORCA_MAC_DEV_SIGN_IDENTITY ?? findDeveloperIdIdentity()
  const signingEnv = devId
    ? { CSC_NAME: devId }
    : { CSC_IDENTITY_AUTO_DISCOVERY: 'false', CSC_NAME: '-' }

  console.log(
    `[build:mac:dev] version=${identity.version} commit=${identity.commit} sign=${devId ?? 'ad-hoc (-)'}`
  )
  prepareMacDevSources()
  const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  await buildDesktopAssets(pnpm)
  for (const script of ['build:native', 'ensure:electron-runtime']) {
    execFileSync(pnpm, ['run', script], {
      env: { ...process.env, ORCA_MACOS_BUNDLE_ID: MAC_DEV_BUNDLE_ID },
      stdio: 'inherit'
    })
  }
  // Always embed Orca Dev's bundle ID in orca-notification-status (even if native helpers were reused).
  execFileSync(
    process.execPath,
    [
      resolve('config/scripts/native-build/macos/build-notification-status-macos.mjs'),
      '--bundle-id',
      MAC_DEV_BUNDLE_ID
    ],
    { stdio: 'inherit' }
  )
  const builderArgs = [
    'exec',
    'electron-builder',
    '--config',
    'config/electron-builder.mac-dev.config.cjs',
    '--mac',
    '--arm64',
    ...(devId ? [] : ['--dir'])
  ]
  execFileSync(pnpm, builderArgs, {
    env: {
      ...process.env,
      ...signingEnv,
      ORCA_MAC_DEV: '1',
      ORCA_BUILD_COMMIT: identity.commit,
      ORCA_LOCAL_BUILD_VERSION: identity.version
    },
    stdio: 'inherit'
  })

  if (!devId) {
    const distDir = resolve('dist')
    const appPath = join(distDir, 'mac-arm64', 'Orca Dev.app')
    const entitlementsPath = resolve('resources/build/entitlements.mac.plist')
    adhocSignMacApp(appPath, entitlementsPath)
    mkdirSync(distDir, { recursive: true })
    packageAdhocArtifacts(appPath, distDir, process.env.ORCA_DEV_ARTIFACT_SHA || identity.commit)
  }
}
