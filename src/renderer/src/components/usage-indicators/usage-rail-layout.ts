import type { ActivityBarPosition } from '../../../../shared/ui-chrome/ui-chrome-types'

export type UsageIndicatorAnchorSide = 'top' | 'right' | 'bottom' | 'left'
export type UsageIndicatorAnchorAlign = 'start' | 'center' | 'end'
export type UsageRingStripPlacement = 'right-rail' | 'left-rail' | 'horizontal'

export type UsageIndicatorPopoverCollisionPadding = {
  top: number
  bottom: number
  left: number
  right: number
}

export type UsageIndicatorPopoverPlacement = {
  side: UsageIndicatorAnchorSide
  align: UsageIndicatorAnchorAlign
  tooltipSide: UsageIndicatorAnchorSide
  collisionPadding: UsageIndicatorPopoverCollisionPadding
}

const DEFAULT_COLLISION_PADDING: UsageIndicatorPopoverCollisionPadding = {
  top: 8,
  bottom: 32,
  left: 8,
  right: 8
}

/** Resolve popover and tooltip anchoring so right-rail rings always open inward to the left. */
export function resolveUsageRingPopoverPlacement(
  placement: UsageRingStripPlacement
): UsageIndicatorPopoverPlacement {
  if (placement === 'right-rail') {
    return {
      side: 'left',
      align: 'end',
      tooltipSide: 'left',
      collisionPadding: DEFAULT_COLLISION_PADDING
    }
  }
  if (placement === 'left-rail') {
    return {
      side: 'right',
      align: 'end',
      tooltipSide: 'right',
      collisionPadding: DEFAULT_COLLISION_PADDING
    }
  }
  return {
    side: 'top',
    align: 'start',
    tooltipSide: 'top',
    collisionPadding: DEFAULT_COLLISION_PADDING
  }
}

export function defaultUsageRingStripPlacement(
  orientation: 'vertical' | 'horizontal'
): UsageRingStripPlacement {
  return orientation === 'vertical' ? 'right-rail' : 'horizontal'
}

/**
 * Only render the standalone right utility rail when RightSidebar's own side plugin rail
 * is not currently visible, so desktop never displays two stacked vertical rails on the right edge.
 */
export function shouldShowStandaloneUsageRightRail(params: {
  shouldMountRightSidebar: boolean
  rightSidebarOpen: boolean
  activityBarPosition: ActivityBarPosition
}): boolean {
  const rightSidebarHostsSideRail =
    params.shouldMountRightSidebar &&
    params.rightSidebarOpen &&
    params.activityBarPosition === 'side'
  return !rightSidebarHostsSideRail
}
