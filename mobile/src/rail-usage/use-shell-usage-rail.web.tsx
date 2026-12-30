import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
import type { BridgeSideStripFree } from '../mobile-web-shell/bridge/page-geometry/bridge-side-strip-cover'
import type { RailBotsSource } from './rail-bot-targets'

/** The native shell owns the Duo side rail; web pages rendered inside it never mount a second one. */
export function useShellUsageRail(
  _hostId: string,
  _room: 'whole' | BridgeSideStripFree | null
): void {}

/** The native shell owns the Duo side rail; web pages rendered inside it never mount a second one. */
export function useFocusedUsageRail(
  _snapshot: AccountsSnapshot | null,
  _bots: RailBotsSource | null = null
): void {}
