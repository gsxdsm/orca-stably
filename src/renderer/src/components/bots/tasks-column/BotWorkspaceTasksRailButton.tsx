import React, { useMemo } from 'react'
import { ListChecks } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { keepPaneFocusPressProps } from '@/lib/overlay-interaction/focus-keeping-press'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useNow } from '@/lib/window-activity/use-now'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import { isPersonWorkspaceKey } from '../../../../../shared/workspace/identity/person-workspace-key'
import { RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME } from '../../right-sidebar/layout/right-sidebar-titlebar-drag-regions'
import { useWorkspaceAgent } from '@/lib/bots/workspaces/bot-workspace'
import { useBotItems } from '../items/list/use-bot-items'
import { bucketBotWorkspaceItems } from './bot-workspace-tasks-model'
import {
  toggleBotWorkspaceTasksOpen,
  useBotWorkspaceTasksOpen
} from './bot-workspace-tasks-rail-state'

const EMPTY_ITEMS: readonly BotItem[] = []

export function useActiveBotWorkspaceAgent(providedWorkspaceId?: string | null): Bot | null {
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const activeView = useAppStoreKey('activeView')
  const workspaceId =
    providedWorkspaceId !== undefined
      ? providedWorkspaceId
      : activeView === 'terminal'
        ? activeWorktreeId
        : null
  const isTeammateWorkspace = workspaceId ? isPersonWorkspaceKey(workspaceId) : false
  const resolved = useWorkspaceAgent(isTeammateWorkspace ? null : workspaceId)
  return resolved?.isOwnWorkspace ? resolved.agent : null
}

/**
 * Resolves the active bot workspace (if any) and renders a far-right sidebar rail icon button
 * that toggles BotWorkspaceTasksColumn open/closed with a live Needs-you / open count badge.
 */
export function BotWorkspaceTasksRailButton({
  workspaceId: providedWorkspaceId,
  bot: providedBot
}: {
  workspaceId?: string | null
  bot?: Bot | null
}): React.JSX.Element | null {
  const resolvedBot = useActiveBotWorkspaceAgent(providedWorkspaceId)
  const bot = providedBot !== undefined ? providedBot : resolvedBot
  if (!bot) {
    return null
  }
  return <BotWorkspaceTasksRailButtonInner bot={bot} />
}

function BotWorkspaceTasksRailButtonInner({ bot }: { bot: Bot }): React.JSX.Element {
  const now = useNow(60_000)
  const open = useBotWorkspaceTasksOpen()
  const { read } = useBotItems(bot)
  const items = read?.items ?? EMPTY_ITEMS
  const buckets = useMemo(() => bucketBotWorkspaceItems(items, '', now), [items, now])
  return (
    <BotWorkspaceTasksRailButtonView
      botName={bot.name}
      open={open}
      needsYouCount={buckets.needsYou.length}
      totalOpen={buckets.totalOpen}
      onToggle={toggleBotWorkspaceTasksOpen}
    />
  )
}

export function BotWorkspaceTasksRailButtonView({
  botName,
  open,
  needsYouCount,
  totalOpen,
  onToggle
}: {
  botName: string
  open: boolean
  needsYouCount: number
  totalOpen: number
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const badgeCount = needsYouCount > 0 ? needsYouCount : totalOpen
  const label = open
    ? t('botWorkspaceTasks.collapse', 'Hide {{name}} tasks', { name: botName })
    : t('botWorkspaceTasks.expand', 'Show {{name}} tasks', { name: botName })

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onToggle}
          {...keepPaneFocusPressProps}
          aria-label={label}
          aria-pressed={open}
          data-activity-item-id="bot-workspace-tasks"
          data-testid="bot-workspace-tasks-rail-button"
          className={cn(
            'group relative flex h-10 w-10 shrink-0 items-center justify-center transition-colors focus-visible:outline-none',
            RIGHT_SIDEBAR_HEADER_NO_DRAG_CLASS_NAME,
            open
              ? 'text-tab-active-foreground'
              : 'text-tab-inactive-foreground hover:text-tab-active-foreground'
          )}
        >
          <span
            className={cn(
              'flex size-7 items-center justify-center rounded-md border border-transparent transition-colors group-focus-visible:ring-1 group-focus-visible:ring-ring',
              open ? 'bg-pill-active-bg' : 'bg-pill-bg group-hover:bg-pill-hover-bg'
            )}
          >
            <ListChecks size={18} aria-hidden />
          </span>
          {badgeCount > 0 ? (
            <span
              aria-hidden="true"
              data-testid="bot-workspace-tasks-rail-badge"
              className={cn(
                'absolute right-0.5 top-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-0.5 text-3xs leading-none tabular-nums',
                needsYouCount > 0
                  ? 'bg-amber-500 font-semibold text-white'
                  : 'border border-border bg-background text-foreground'
              )}
            >
              {badgeCount}
            </span>
          ) : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
