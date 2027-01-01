import React from 'react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  BotWorkspaceTasksRailButton,
  useActiveBotWorkspaceAgent
} from '@/components/bots/tasks-column/BotWorkspaceTasksRailButton'

/**
 * Tasks toggle button mounted inside RightSidebar's far-right plugin rail
 * (quota/usage side rail rings are disabled).
 */
export function RightSidebarPluginRailExtras(): React.JSX.Element {
  return <BotWorkspaceTasksRailButton />
}

/**
 * Far-right desktop rail shown when RightSidebar's own side plugin rail is hidden or collapsed.
 * Hosts only the active bot's Tasks toggle button (quota/usage side rail rings are disabled).
 */
export const UsageRightRail = React.memo(function UsageRightRail({
  className
}: {
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const activeBot = useActiveBotWorkspaceAgent()
  if (!activeBot) {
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
      <BotWorkspaceTasksRailButton bot={activeBot} />
    </aside>
  )
})
