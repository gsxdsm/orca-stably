import { applyAppIcon } from './app-icon'

export function applyStartupAppIcon(value: unknown): void {
  if (process.resourcesPath?.includes('Orca Dev.app')) {
    return
  }
  applyAppIcon(value)
}
