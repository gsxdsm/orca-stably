import type { LayoutChangeEvent, ViewStyle } from 'react-native'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'

export type TabletUsageRailState = {
  hostId: string
  snapshot: AccountsSnapshot | null
  compact: boolean
  expanded: boolean
  floatingToggle: boolean
  /** Space reserved beside the page. */
  width: number
  /** The page's top edge, which the rail starts level with. */
  top: number
  /** Keeps the page clear of the rail. */
  pageStyle: ViewStyle | null
  onPageLayout: (event: LayoutChangeEvent) => void
}

/**
 * Quota/usage side rail is disabled on tablet and compact Android screens; still forwards shell layout.
 */
export function useTabletUsageRail(
  hostId: string,
  onShellLayout: (event: LayoutChangeEvent) => void,
  _allowed: boolean
): TabletUsageRailState {
  return {
    hostId,
    snapshot: null,
    compact: false,
    expanded: false,
    floatingToggle: false,
    width: 0,
    top: 0,
    pageStyle: null,
    onPageLayout: onShellLayout
  }
}

/** Disabled: quota/usage side rail is turned off. */
export function TabletUsageRail(_props: { rail: TabletUsageRailState }): React.JSX.Element | null {
  return null
}
