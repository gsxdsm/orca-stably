import type { Translate } from '@/i18n/use-translate'

/** "15 min", "1 h", "4 h". */
export function minutesLabel(minutes: number, t: Translate): string {
  return minutes >= 60 && minutes % 60 === 0
    ? t('bots.secrets.hours', '{{count}} h', { count: minutes / 60 })
    : t('bots.secrets.minutes', '{{count}} min', { count: minutes })
}

/** "Orca agents" from `op://Orca agents/npm publish/token`. */
export function vaultOf(ref: string): string {
  return ref.replace(/^op:\/\//, '').split('/')[0] ?? ''
}
