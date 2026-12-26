import { existsSync } from 'node:fs'
import { app, nativeImage } from 'electron'
import { isValidAppVersion } from '../../../shared/app-lifecycle/identity/app-version'
import { applyAppIcon } from '../../window/desktop-integration/app-icon'

const DEV_BUILD_VERSION_ENV = 'ORCA_DEV_BUILD_VERSION'
const DEV_DOCK_ICON_PATH_ENV = 'ORCA_DEV_DOCK_ICON_PATH'

export function applyStudioDevVersionOverride(): void {
  if (app.isPackaged) {
    return
  }
  const override = process.env[DEV_BUILD_VERSION_ENV]?.trim()
  if (!override || !isValidAppVersion(override)) {
    return
  }
  Object.defineProperty(app, 'getVersion', {
    value: () => override,
    configurable: true
  })
}

export function applyStudioDevDockIcon(): boolean {
  if (app.isPackaged || process.platform !== 'darwin') {
    return false
  }
  const iconPath = getStudioDevDockIconPath()
  if (!iconPath) {
    return false
  }
  const image = nativeImage.createFromPath(iconPath)
  if (image.isEmpty()) {
    return false
  }
  app.dock?.setIcon(image)
  return true
}

export function scheduleStudioDevDockIconReapply(): void {
  if (!applyStudioDevDockIcon()) {
    return
  }
  // app.dock.show() in --serve mode is async; re-apply after AppKit finishes showing the Dock tile.
  for (const delayMs of [300, 1200]) {
    const timer = setTimeout(() => {
      applyStudioDevDockIcon()
    }, delayMs)
    timer.unref?.()
  }
}

export function getStudioDevDockIconPath(): string | null {
  if (app.isPackaged || process.platform !== 'darwin') {
    return null
  }
  const iconPath = process.env[DEV_DOCK_ICON_PATH_ENV]?.trim()
  return iconPath && existsSync(iconPath) ? iconPath : null
}

export function applyStudioDevAboutPanelOverrides(
  options: Electron.AboutPanelOptionsOptions
): Electron.AboutPanelOptionsOptions {
  if (app.isPackaged || process.platform !== 'darwin') {
    return options
  }
  const hasDevVersion = Boolean(process.env[DEV_BUILD_VERSION_ENV]?.trim())
  const iconPath = getStudioDevDockIconPath()
  if (!hasDevVersion && !iconPath) {
    return options
  }
  return {
    ...options,
    ...(hasDevVersion ? { version: '' } : {}),
    ...(iconPath ? { iconPath } : {})
  }
}

export function applyStartupAppIconWithDevOverride(value: unknown): void {
  if (applyStudioDevDockIcon()) {
    return
  }
  applyAppIcon(value)
}
