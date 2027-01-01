import React, { memo } from 'react'
import {
  ArrowLeft,
  Cpu,
  GitPullRequest,
  LayoutGrid,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Plus
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiShortTimeAgo } from '@/i18n/short-time-ago'
import { cn } from '@/lib/class-names'
import { botRefKey } from '@/lib/bot-hosts'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { Bot } from '../../../../../shared/bot-types'
import {
  botItemActivityAt,
  formatBotItemNumber,
  isBotItemLive,
  isLiveBotItemWorker,
  type BotItem
} from '../../../../../shared/bots/items/bot-items'
import { BotAvatar } from '../avatars/BotAvatar'
import { BotItemStatusIcon } from '../items/status/BotItemStatusIcon'
import { BotItemView } from '../items/BotItemView'
import { BotItemSnoozeScope } from '../items/status/BotItemSnooze'
import { BotItemStatusNoteScope } from '../items/status/BotItemStatusNoteDialog'
import { BotTaskRowActionsMenu, type BotTaskQuickActionHandlers } from '../items/BotTaskRowActions'

const RIGHT_TITLEBAR_SPACER_STYLE: React.CSSProperties & { WebkitAppRegion: string } = {
  width:
    'max(0px, calc(40px + var(--window-controls-width, 0px) - var(--standalone-right-rail-width, 0px)))',
  WebkitAppRegion: 'no-drag'
}

const NO_DRAG_STYLE = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

export function BotWorkspaceTasksHeader({
  bot,
  hostLabel,
  offline,
  totalOpen,
  onNewTask,
  onOpenHub,
  onCollapse,
  reserveClosedRightSidebarToggleSpace
}: {
  bot: Bot
  hostLabel: string | null
  offline: boolean
  totalOpen: number
  onNewTask: () => void
  onOpenHub: () => void
  onCollapse: () => void
  reserveClosedRightSidebarToggleSpace?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const rightSidebarOpen = useAppStoreKey('rightSidebarOpen')
  const reserveRightTitlebarSpace = reserveClosedRightSidebarToggleSpace ?? !rightSidebarOpen
  return (
    <header className="@container/tasks-header flex h-(--app-header-height) min-w-0 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-border/60 px-3">
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <div className="relative shrink-0">
          <BotAvatar bot={bot} className="size-5 rounded text-[10px]" />
          <span
            aria-hidden
            className={cn(
              'absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-2 ring-background',
              offline ? 'bg-muted-foreground/50' : 'bg-emerald-500'
            )}
          />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          <span className="shrink-0 text-xs font-semibold text-foreground">
            {t('botWorkspaceTasks.tasks', 'Tasks')}
          </span>
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-medium tabular-nums text-muted-foreground">
            {totalOpen}
          </span>
          {hostLabel ? (
            <span
              data-testid="bot-workspace-tasks-host-badge"
              title={hostLabel}
              className="min-w-0 truncate rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground @max-[350px]/tasks-header:hidden"
            >
              {hostLabel}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center" style={NO_DRAG_STYLE}>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            size="xs"
            className="h-6 gap-1 px-2 text-[11px]"
            onClick={onNewTask}
            disabled={offline}
            data-testid="bot-workspace-new-task-button"
          >
            <Plus className="size-3" aria-hidden />
            <span>{t('botTasks.newTask', 'New task')}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground hover:text-foreground"
            onClick={onOpenHub}
            title={t('botWorkspaceTasks.openAllTasks', 'Open Bot & Task Hub')}
            aria-label={t('botWorkspaceTasks.openAllTasks', 'Open Bot & Task Hub')}
          >
            <LayoutGrid className="size-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 text-muted-foreground hover:text-foreground"
            onClick={onCollapse}
            title={t('botWorkspaceTasks.collapse', 'Hide tasks panel')}
            aria-label={t('botWorkspaceTasks.collapse', 'Hide tasks panel')}
            data-testid="bot-workspace-tasks-collapse-button"
          >
            <PanelRightClose className="size-3.5" aria-hidden />
          </Button>
        </div>
        {reserveRightTitlebarSpace ? (
          <div
            data-testid="bot-workspace-tasks-right-titlebar-spacer"
            data-window-controls-inset=""
            className="shrink-0"
            style={RIGHT_TITLEBAR_SPACER_STYLE}
          />
        ) : null}
      </div>
    </header>
  )
}

export function BotWorkspaceTasksCollapsedRail({
  botName,
  needsYouCount,
  totalOpen,
  onExpand,
  reserveClosedRightSidebarToggleSpace
}: {
  botName: string
  needsYouCount: number
  totalOpen: number
  onExpand: () => void
  reserveClosedRightSidebarToggleSpace?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const rightSidebarOpen = useAppStoreKey('rightSidebarOpen')
  const reserveRightTitlebarSpace = reserveClosedRightSidebarToggleSpace ?? !rightSidebarOpen
  return (
    <div
      data-testid="bot-workspace-tasks-collapsed-rail"
      className={cn(
        'flex shrink-0 flex-col items-center gap-2 border-l border-border/60 bg-background/95 px-1.5 py-2.5',
        reserveRightTitlebarSpace && 'pt-[calc(var(--app-header-height)+0.25rem)]'
      )}
    >
      <button
        type="button"
        onClick={onExpand}
        title={t('botWorkspaceTasks.expand', 'Show {{name}} tasks', { name: botName })}
        aria-label={t('botWorkspaceTasks.expand', 'Show {{name}} tasks', { name: botName })}
        data-testid="bot-workspace-tasks-expand-button"
        className="flex flex-col items-center gap-1.5 rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
      >
        <PanelRightOpen className="size-4" aria-hidden />
        <span className="[writing-mode:vertical-rl] text-[11px] font-medium tracking-tight">
          {t('botWorkspaceTasks.tasks', 'Tasks')}
        </span>
        {needsYouCount > 0 ? (
          <span className="rounded-full bg-amber-500 px-1.5 py-px text-[10px] font-semibold tabular-nums text-white">
            {needsYouCount}
          </span>
        ) : totalOpen > 0 ? (
          <span className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium tabular-nums text-foreground">
            {totalOpen}
          </span>
        ) : null}
      </button>
    </div>
  )
}

export function BotWorkspaceTaskDetailPane({
  bot,
  item,
  onBack,
  onJumpToChat
}: {
  bot: Bot
  item: BotItem
  onBack: () => void
  onJumpToChat: (item: BotItem) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      className="flex min-h-0 flex-1 flex-col [--bot-item-surface:var(--background)]"
      data-testid="bot-workspace-task-detail"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-3 py-1.5">
        <button
          type="button"
          onClick={onBack}
          data-testid="bot-workspace-task-back-button"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          <span>{t('botWorkspaceTasks.backToTasks', 'All tasks')}</span>
        </button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-6 gap-1 px-2 text-[11px]"
          onClick={() => onJumpToChat(item)}
          data-testid="bot-workspace-task-jump-chat-button"
        >
          <MessageSquare className="size-3" aria-hidden />
          <span>{t('botWorkspaceTasks.jumpToChat', 'Jump to chat')}</span>
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <BotItemStatusNoteScope key={`${botRefKey(bot)}\0${item.uid}`}>
          <BotItemSnoozeScope>
            <BotItemView bot={bot} uid={item.uid} listed={item} />
          </BotItemSnoozeScope>
        </BotItemStatusNoteScope>
      </div>
    </div>
  )
}

export const BotWorkspaceTaskSection = memo(function BotWorkspaceTaskSection({
  bot,
  title,
  items,
  now,
  offline = false,
  onSelect,
  quickActions
}: {
  bot: Bot
  title: string
  items: readonly BotItem[]
  now: number
  offline?: boolean
  onSelect: (item: BotItem) => void
  quickActions?: BotTaskQuickActionHandlers
}): React.JSX.Element | null {
  if (items.length === 0) {
    return null
  }
  return (
    <section aria-label={title}>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/50 bg-muted/40 px-3 py-1 backdrop-blur-xs">
        <span className="text-[11px] font-medium text-muted-foreground">{title}</span>
        <span className="text-[11px] tabular-nums text-muted-foreground">{items.length}</span>
      </div>
      {items.map((item) => (
        <BotWorkspaceTaskRow
          key={item.uid}
          bot={bot}
          item={item}
          now={now}
          offline={offline}
          onSelect={() => onSelect(item)}
          quickActions={quickActions}
        />
      ))}
    </section>
  )
})

export const BotWorkspaceTaskRow = memo(function BotWorkspaceTaskRow({
  bot,
  item,
  now,
  offline = false,
  onSelect,
  quickActions
}: {
  bot: Bot
  item: BotItem
  now: number
  offline?: boolean
  onSelect: () => void
  quickActions?: BotTaskQuickActionHandlers
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const liveWorkers = item.links.filter(
    (link) => link.kind === 'dispatch' && isLiveBotItemWorker(link.state)
  ).length
  const openPr = item.links.find(
    (link) =>
      (link.kind === 'pr' || link.kind === 'dispatch') &&
      link.pr?.shown === true &&
      (link.pr.state === 'open' || link.pr.state === 'draft')
  )
  const prNumber =
    openPr && (openPr.kind === 'pr' || openPr.kind === 'dispatch') && openPr.pr?.shown
      ? openPr.pr.number
      : null
  const age = formatUiShortTimeAgo(botItemActivityAt(item, now), locale, now)

  return (
    <div
      data-testid={`bot-workspace-task-row-${item.number}`}
      className="group flex w-full items-start gap-1 border-b border-border/40 px-3 py-2 text-left transition hover:bg-accent/50"
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-start gap-2 text-left focus-visible:outline-none"
      >
        <span className="mt-0.5 shrink-0">
          <BotItemStatusIcon
            status={item.status}
            className={isBotItemLive(item) ? 'animate-pulse' : undefined}
          />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {formatBotItemNumber(item.number)}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
              {item.title}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
            {liveWorkers > 0 ? (
              <span className="inline-flex items-center gap-0.5 font-medium text-sky-600 dark:text-sky-400">
                <Cpu className="size-2.5 animate-pulse" aria-hidden />
                <span className="tabular-nums">
                  {t('botTasks.row.workers', '{{count}} live', { count: liveWorkers })}
                </span>
              </span>
            ) : null}
            {prNumber !== null ? (
              <span className="inline-flex items-center gap-0.5 tabular-nums text-emerald-600 dark:text-emerald-400">
                <GitPullRequest className="size-2.5" aria-hidden />
                <span>#{prNumber}</span>
              </span>
            ) : null}
            <span className="ml-auto shrink-0 tabular-nums">{age}</span>
          </div>
        </div>
      </button>
      {quickActions ? (
        <div className="mt-0.5 shrink-0">
          <BotTaskRowActionsMenu bot={bot} item={item} actions={quickActions} disabled={offline} />
        </div>
      ) : null}
    </div>
  )
})
