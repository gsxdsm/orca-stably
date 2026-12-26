import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { UsageIndicatorMenu } from './UsageIndicatorMenu'
import { formatUsageRingLabel, UsageRing } from './UsageRing'
import {
  defaultUsageRingStripPlacement,
  resolveUsageRingPopoverPlacement,
  type UsageRingStripPlacement
} from './usage-rail-layout'
import {
  useUsageIndicatorProviders,
  type UsageIndicatorState
} from './use-usage-indicator-providers'

/** Every shown provider's ring at full size; a strip with more than fits scrolls instead of shrinking them. */
export function UsageRingStrip({
  orientation,
  placement,
  className
}: {
  orientation: 'vertical' | 'horizontal'
  placement?: UsageRingStripPlacement
  className?: string
}): React.JSX.Element | null {
  const state = useUsageIndicatorProviders()
  return (
    <UsageRingStripContent
      orientation={orientation}
      placement={placement ?? defaultUsageRingStripPlacement(orientation)}
      state={state}
      className={className}
    />
  )
}

export function UsageRingStripContent({
  orientation,
  placement,
  state,
  className
}: {
  orientation: 'vertical' | 'horizontal'
  placement: UsageRingStripPlacement
  state: UsageIndicatorState
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  if (state.readings.length === 0) {
    return null
  }
  const vertical = orientation === 'vertical'
  const popover = resolveUsageRingPopoverPlacement(placement)
  return (
    <div
      role="group"
      aria-label={t('usageIndicators.rings.label', 'Agent usage')}
      data-usage-ring-strip={orientation}
      data-usage-ring-placement={placement}
      className={cn(
        'flex min-h-0 min-w-0 items-center',
        vertical
          ? 'scrollbar-sleek flex-col gap-2 overflow-y-auto py-1'
          : 'scrollbar-none flex-row gap-2.5 overflow-x-auto px-3 py-1',
        className
      )}
    >
      {state.readings.map((reading) => (
        <UsageIndicatorMenu
          key={reading.provider}
          side={popover.side}
          align={popover.align}
          collisionPadding={popover.collisionPadding}
          tooltip={formatUsageRingLabel(reading, state, t)}
          tooltipSide={popover.tooltipSide}
        >
          <UsageRing reading={reading} state={state} hideNativeTitle />
        </UsageIndicatorMenu>
      ))}
    </div>
  )
}
