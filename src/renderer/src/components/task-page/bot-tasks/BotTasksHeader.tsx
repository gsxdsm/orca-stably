import React from 'react'
import { ChevronDown, ExternalLink, Home, Layers, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { TaskProvider } from '../../../../../shared/work-items/task-providers'
import type { BotTasksStatusCounts } from './bot-tasks-filtering'
import type { BotTasksMachine } from './use-all-bot-tasks'
import { setBotHubLandingEnabled, useBotHubLandingEnabled } from './bot-hub-landing'

const TRACKERS: readonly { id: TaskProvider; label: string }[] = [
  { id: 'github', label: 'GitHub' },
  { id: 'linear', label: 'Linear' },
  { id: 'jira', label: 'Jira' },
  { id: 'gitlab', label: 'GitLab' }
]

export function BotTasksHeader({
  counts,
  machines,
  hasBots,
  onNewTask,
  onOpenTracker,
  onOpenWorkspaces
}: {
  counts: BotTasksStatusCounts
  machines?: readonly BotTasksMachine[]
  hasBots: boolean
  onNewTask: () => void
  onOpenTracker: (provider: TaskProvider) => void
  onOpenWorkspaces?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const landingDefault = useBotHubLandingEnabled()

  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <h1 className="text-[15px] font-semibold tracking-tight text-foreground">
          {t('botHub.title', 'Bot & Task Hub')}
        </h1>

        <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
          {counts.needs_you > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-medium tabular-nums text-amber-700 dark:text-amber-300">
              {t('botTasks.summary.needsYou', '{{count}} need you', { count: counts.needs_you })}
            </span>
          ) : null}
          <span className="tabular-nums">
            {t('botTasks.summary.inProgress', '{{count}} in progress', { count: counts.working })}
          </span>
        </div>

        {machines && machines.length > 0 ? (
          <div
            className="hidden items-center gap-1.5 lg:flex"
            data-testid="bot-hub-machines-status"
          >
            {machines.map((machine) => (
              <span
                key={machine.hostId}
                className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/30 px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                <span
                  aria-hidden
                  className={cn(
                    'size-1.5 rounded-full',
                    machine.offline ? 'bg-muted-foreground/50' : 'bg-emerald-500'
                  )}
                />
                <span className="max-w-[110px] truncate">{machine.label}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {onOpenWorkspaces ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={onOpenWorkspaces}
            data-testid="bot-hub-open-workspaces-button"
          >
            <Layers className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">{t('appRail.workspaces', 'Workspaces')}</span>
          </Button>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={landingDefault}
          className={cn(
            'h-7 gap-1 px-2 text-xs',
            landingDefault
              ? 'bg-accent/70 text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
          onClick={() => setBotHubLandingEnabled(!landingDefault)}
          title={
            landingDefault
              ? t('botHub.landing.onTooltip', 'Opens Bot & Task Hub by default on launch')
              : t(
                  'botHub.landing.offTooltip',
                  'Click to make Bot & Task Hub the default landing view'
                )
          }
          data-testid="bot-hub-landing-toggle"
        >
          <Home className="size-3" aria-hidden />
          <span className="hidden md:inline">
            {landingDefault
              ? t('botHub.landing.on', 'Default home')
              : t('botHub.landing.off', 'Set as home')}
          </span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              data-testid="bot-tasks-trackers-trigger"
            >
              <span>{t('botTasks.trackers.menu', 'Trackers')}</span>
              <ChevronDown className="size-3" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-[160px]">
            <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
              {t('botTasks.trackers.label', 'External trackers')}
            </DropdownMenuLabel>
            {TRACKERS.map((tracker) => (
              <DropdownMenuItem
                key={tracker.id}
                onSelect={() => onOpenTracker(tracker.id)}
                className="gap-2 text-xs"
              >
                <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden />
                <span>{tracker.label}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          type="button"
          size="sm"
          className="h-7 gap-1.5 px-2.5 text-xs"
          onClick={onNewTask}
          disabled={!hasBots}
          data-testid="bot-tasks-new-button"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>{t('botTasks.newTask', 'New task')}</span>
        </Button>
      </div>
    </header>
  )
}
