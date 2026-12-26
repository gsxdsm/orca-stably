import React, { memo } from 'react'
import { Cpu, Filter } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { BotAvatar } from '../../bots/avatars/BotAvatar'
import type { BotHubRosterEntry } from './bot-hub-model'

export const BotHubRosterStrip = memo(function BotHubRosterStrip({
  roster,
  multiMachine,
  filteredBotKey,
  onOpenBot,
  onToggleFilterBot
}: {
  roster: readonly BotHubRosterEntry[]
  multiMachine: boolean
  filteredBotKey: string | null
  onOpenBot: (entry: BotHubRosterEntry) => void
  onToggleFilterBot: (botKey: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()

  if (roster.length === 0) {
    return null
  }

  return (
    <section
      aria-label={t('botHub.roster.label', 'Bots')}
      data-testid="bot-hub-roster-strip"
      className="shrink-0 border-b border-border/60 bg-muted/15 px-4 py-2.5"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {t('botHub.roster.heading', 'Bots')}
          <span className="ml-1.5 tabular-nums text-muted-foreground/70">{roster.length}</span>
        </span>
        {filteredBotKey ? (
          <button
            type="button"
            onClick={() => onToggleFilterBot(filteredBotKey)}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            {t('botHub.roster.clearFilter', 'Show all bots')}
          </button>
        ) : null}
      </div>

      <div className="scrollbar-sleek flex items-stretch gap-2 overflow-x-auto pb-0.5">
        {roster.map((entry) => {
          const isFiltered = filteredBotKey === entry.botKey
          const hasLive = entry.liveWorkerCount > 0 || entry.workingCount > 0
          return (
            <div
              key={entry.botKey}
              data-testid={`bot-hub-roster-card-${entry.bot.id}`}
              className={cn(
                'group flex min-w-[184px] max-w-[236px] shrink-0 items-center gap-2 rounded-lg border px-2.5 py-2 transition',
                isFiltered
                  ? 'border-primary/60 bg-accent/80 shadow-xs'
                  : 'border-border/60 bg-background/80 hover:border-border hover:bg-accent/40'
              )}
            >
              <button
                type="button"
                onClick={() => onOpenBot(entry)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none"
                title={t('botHub.roster.openBot', 'Open {{name}} task-centric view', {
                  name: entry.bot.name
                })}
              >
                <div className="relative shrink-0">
                  <BotAvatar bot={entry.bot} className="size-7 rounded-md text-xs" />
                  <span
                    aria-hidden
                    className={cn(
                      'absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-background',
                      entry.offline
                        ? 'bg-muted-foreground/50'
                        : entry.needsYouCount > 0
                          ? 'bg-amber-500'
                          : hasLive
                            ? 'bg-emerald-500'
                            : 'bg-emerald-500/70'
                    )}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-foreground">
                      {entry.bot.name}
                    </span>
                    {multiMachine && entry.hostLabel ? (
                      <span className="shrink-0 rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">
                        {entry.hostLabel}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                    {entry.needsYouCount > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-amber-500/15 px-1.5 py-px font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                        {t('botHub.roster.needsYou', '{{count}} need you', {
                          count: entry.needsYouCount
                        })}
                      </span>
                    ) : null}
                    {entry.workingCount > 0 || entry.liveWorkerCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 font-medium tabular-nums text-sky-600 dark:text-sky-400">
                        <Cpu
                          className={cn('size-2.5', entry.liveWorkerCount > 0 && 'animate-pulse')}
                          aria-hidden
                        />
                        <span>
                          {entry.workingCount > 0
                            ? t('botHub.roster.working', '{{count}} active', {
                                count: entry.workingCount
                              })
                            : t('botHub.roster.live', '{{count}} live', {
                                count: entry.liveWorkerCount
                              })}
                        </span>
                      </span>
                    ) : null}
                    {entry.needsYouCount === 0 &&
                    entry.workingCount === 0 &&
                    entry.liveWorkerCount === 0 ? (
                      <span className="tabular-nums">
                        {entry.openCount > 0
                          ? t('botHub.roster.open', '{{count}} open', { count: entry.openCount })
                          : entry.offline
                            ? t('common.offline', 'Offline')
                            : t('botHub.roster.idle', 'Idle')}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onToggleFilterBot(entry.botKey)}
                aria-pressed={isFiltered}
                aria-label={t('botHub.roster.filterToBot', 'Filter tasks to {{name}}', {
                  name: entry.bot.name
                })}
                title={t('botHub.roster.filterToBot', 'Filter tasks to {{name}}', {
                  name: entry.bot.name
                })}
                className={cn(
                  'shrink-0 rounded p-1 transition',
                  isFiltered
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground/50 opacity-0 hover:bg-muted hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100'
                )}
              >
                <Filter className="size-3" aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
})
