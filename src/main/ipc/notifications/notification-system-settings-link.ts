import { shell } from 'electron'
import { getMacosNotificationBundleId } from '../../notifications/macos-notification-bundle-id'

const MACOS_NOTIFICATION_SETTINGS_URL =
  'x-apple.systempreferences:com.apple.Notifications-Settings.extension'

async function getMacNotificationSettingsUrl(): Promise<string> {
  return `${MACOS_NOTIFICATION_SETTINGS_URL}?id=${encodeURIComponent(await getMacosNotificationBundleId())}`
}

export function openNotificationSystemSettings(): void {
  if (process.platform === 'darwin') {
    void getMacNotificationSettingsUrl().then((url) => shell.openExternal(url))
  } else if (process.platform === 'win32') {
    void shell.openExternal('ms-settings:notifications')
  }
}
