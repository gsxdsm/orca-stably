import { describe, expect, it } from 'vitest'
import {
  defaultUsageRingStripPlacement,
  resolveUsageRingPopoverPlacement,
  shouldShowStandaloneUsageRightRail
} from './usage-rail-layout'

describe('usage-rail-layout', () => {
  it('anchors right-rail popovers and tooltips inward to the left with viewport collision padding', () => {
    const placement = resolveUsageRingPopoverPlacement('right-rail')
    expect(placement).toEqual({
      side: 'left',
      align: 'end',
      tooltipSide: 'left',
      collisionPadding: { top: 8, bottom: 32, left: 8, right: 8 }
    })
  })

  it('defaults vertical strips to right-rail placement and horizontal strips to top', () => {
    expect(defaultUsageRingStripPlacement('vertical')).toBe('right-rail')
    expect(defaultUsageRingStripPlacement('horizontal')).toBe('horizontal')
    expect(resolveUsageRingPopoverPlacement('horizontal')).toEqual({
      side: 'top',
      align: 'start',
      tooltipSide: 'top',
      collisionPadding: { top: 8, bottom: 32, left: 8, right: 8 }
    })
  })

  it('hides standalone right rail when RightSidebar already hosts the far-right plugin rail', () => {
    expect(
      shouldShowStandaloneUsageRightRail({
        shouldMountRightSidebar: true,
        rightSidebarOpen: true,
        activityBarPosition: 'side'
      })
    ).toBe(false)

    expect(
      shouldShowStandaloneUsageRightRail({
        shouldMountRightSidebar: true,
        rightSidebarOpen: false,
        activityBarPosition: 'side'
      })
    ).toBe(true)

    expect(
      shouldShowStandaloneUsageRightRail({
        shouldMountRightSidebar: true,
        rightSidebarOpen: true,
        activityBarPosition: 'top'
      })
    ).toBe(true)

    expect(
      shouldShowStandaloneUsageRightRail({
        shouldMountRightSidebar: false,
        rightSidebarOpen: false,
        activityBarPosition: 'side'
      })
    ).toBe(true)
  })
})
