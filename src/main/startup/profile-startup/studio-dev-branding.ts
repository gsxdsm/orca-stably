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
  const iconPath = process.env[DEV_DOCK_ICON_PATH_ENV]?.trim()
  if (!iconPath || !existsSync(iconPath)) {
    return false
  }
  const image = nativeImage.createFromPath(iconPath)
  if (image.isEmpty()) {
    return false
  }
  app.dock?.setIcon(image)
  return true
}

export function applyStartupAppIconWithDevOverride(value: unknown): void {
  if (applyStudioDevDockIcon()) {
    return
  }
  applyAppIcon(value)
}
