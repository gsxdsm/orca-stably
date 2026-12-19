import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  BotWorkspaceTasksRailButton,
  useActiveBotWorkspaceAgent
} from '@/components/bots/tasks-column/BotWorkspaceTasksRailButton'
import { UsageRingStripContent } from './UsageRingStrip'
import { useUsageIndicatorProviders } from './use-usage-indicator-providers'

/**
 * Shared Tasks toggle button + bottom-anchored usage rings mounted inside RightSidebar's
 * existing far-right plugin rail so both live in one strip alongside the other plugins.
 */
export function RightSidebarPluginRailExtras(): React.JSX.Element {
  return (
    <>
      <BotWorkspaceTasksRailButton />
      <UsageRingStripContentWithStore />
    </>
  )
}

function UsageRingStripContentWithStore(): React.JSX.Element | null {
  const state = useUsageIndicatorProviders()
  return (
    <UsageRingStripContent
      orientation="vertical"
      placement="right-rail"
      state={state}
      className="mt-auto mb-3.5 w-full shrink"
    />
  )
}

/**
 * Far-right desktop rail shown when RightSidebar's own side plugin rail is hidden or collapsed.
 * Hosts the active bot's Tasks toggle button (if any) and the provider usage rings in one 40px strip.
 */
export const UsageRightRail = React.memo(function UsageRightRail({
  className
}: {
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const state = useUsageIndicatorProviders()
  const activeBot = useActiveBotWorkspaceAgent()
  if (state.readings.length === 0 && !activeBot) {
    return null
  }
  return (
    <aside
      aria-label={t('usageIndicators.rightRail.label', 'Usage sidebar')}
      data-usage-right-rail=""
      data-testid="usage-right-rail"
      className={cn(
        'flex w-10 min-w-[40px] shrink-0 flex-col items-center border-l border-border/60 bg-worktree-sidebar side-activity-bar-windows-inset',
        className
      )}
    >
      {/* Keep the top header band clear and draggable on macOS frameless chrome. */}
      <div
        aria-hidden
        className="h-(--app-header-height) w-full shrink-0"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />
      {activeBot ? <BotWorkspaceTasksRailButton bot={activeBot} /> : null}
      <UsageRingStripContent
        orientation="vertical"
        placement="right-rail"
        state={state}
        className="mt-auto mb-3.5 w-full shrink"
      />
    </aside>
  )
})
