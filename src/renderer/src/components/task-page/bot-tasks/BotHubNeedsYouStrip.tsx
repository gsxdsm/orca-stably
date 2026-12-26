import React, { memo, useState } from 'react'
import { AlertCircle, Check, ChevronDown, ChevronRight, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatBotItemNumber } from '../../../../../shared/bots/items/bot-items'
import { BotAvatar } from '../../bots/avatars/BotAvatar'
import { commentOnBotItem } from '../../bots/items/list/use-bot-items'
import type { BotHubNeedsYouCardModel } from './bot-hub-model'
import type { BotTaskEntry } from './bot-tasks-filtering'

export const BotHubNeedsYouStrip = memo(function BotHubNeedsYouStrip({
  cards,
  multiMachine,
  selectedKey,
  onSelectEntry,
  onOpenBotChat,
  compact = false
}: {
  cards: readonly BotHubNeedsYouCardModel[]
  multiMachine: boolean
  selectedKey: string | null
  onSelectEntry: (entry: BotTaskEntry) => void
  onOpenBotChat?: (entry: BotTaskEntry) => void
  compact?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const [collapsed, setCollapsed] = useState(false)
  const [submittingKey, setSubmittingKey] = useState<string | null>(null)
  const [answeredKeys, setAnsweredKeys] = useState<ReadonlySet<string>>(() => new Set())

  if (cards.length === 0) {
    return null
  }

  const handleQuickReply = async (card: BotHubNeedsYouCardModel, label: string): Promise<void> => {
    const { entry, questionId } = card
    setSubmittingKey(entry.key)
    try {
      await commentOnBotItem(entry.bot, entry.item.uid, label, [], undefined, questionId)
      setAnsweredKeys((prev) => new Set(prev).add(entry.key))
      toast.success(
        t('botHub.needsYou.answered', 'Sent "{{answer}}" to {{bot}}', {
          answer: label,
          bot: entry.bot.name
        })
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(
        t('botHub.needsYou.answerFailed', 'Could not send answer: {{message}}', { message })
      )
    } finally {
      setSubmittingKey((current) => (current === entry.key ? null : current))
    }
  }

  return (
    <section
      aria-label={t('bots.items.status.needsYou', 'Needs you')}
      data-testid={compact ? 'bot-column-needs-you-strip' : 'bot-hub-needs-you-strip'}
      className={cn(
        'shrink-0 border-b border-amber-500/25 bg-amber-500/[0.06]',
        compact ? 'px-3 py-2' : 'px-4 py-2.5'
      )}
    >
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        className="flex w-full items-center gap-1.5 text-left"
      >
        {collapsed ? (
          <ChevronRight className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden />
        ) : (
          <ChevronDown className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden />
        )}
        <AlertCircle className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden />
        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
          {t('bots.items.status.needsYou', 'Needs you')}
        </span>
        <span className="rounded-full bg-amber-500/20 px-1.5 py-px text-[10px] font-semibold tabular-nums text-amber-800 dark:text-amber-200">
          {cards.length}
        </span>
      </button>

      {!collapsed ? (
        <div
          className={cn(
            'mt-2',
            compact
              ? 'flex flex-col gap-2'
              : 'scrollbar-sleek flex items-stretch gap-2.5 overflow-x-auto pb-0.5'
          )}
        >
          {cards.map((card) => {
            const { entry, prompt, gist, options, multiDecision } = card
            const { bot, item, hostLabel } = entry
            const isSelected = selectedKey === entry.key
            const isSubmitting = submittingKey === entry.key
            const isAnswered = answeredKeys.has(entry.key)
            const summaryLine = prompt ?? gist ?? item.description ?? null

            return (
              <div
                key={entry.key}
                data-testid={`needs-you-card-${item.number}`}
                className={cn(
                  'flex flex-col justify-between gap-2 rounded-lg border bg-background p-2.5 transition',
                  compact ? 'w-full' : 'min-w-[280px] max-w-[340px] shrink-0',
                  isSelected
                    ? 'border-amber-500/70 ring-1 ring-amber-500/30'
                    : 'border-amber-500/30 hover:border-amber-500/50'
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                      {!compact ? (
                        <>
                          <BotAvatar bot={bot} className="size-4 shrink-0 rounded text-[9px]" />
                          <span className="truncate font-medium text-foreground">{bot.name}</span>
                        </>
                      ) : null}
                      {!compact && multiMachine && hostLabel ? (
                        <span className="shrink-0 rounded bg-muted px-1 py-px text-[10px] font-medium">
                          {hostLabel}
                        </span>
                      ) : null}
                      <span className="shrink-0 tabular-nums">
                        {formatBotItemNumber(item.number)}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectEntry(entry)}
                        className="rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {t('botHub.needsYou.details', 'Details')}
                      </button>
                      {onOpenBotChat ? (
                        <button
                          type="button"
                          onClick={() => onOpenBotChat(entry)}
                          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                          title={t('botTasks.detail.openBotChat', 'Open bot chat')}
                        >
                          <MessageSquare className="size-2.5" aria-hidden />
                          <span>{t('botHub.needsYou.chat', 'Chat')}</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="mt-1 block w-full text-left"
                  >
                    <p className="truncate text-xs font-semibold text-foreground">{item.title}</p>
                    {summaryLine ? (
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                        {summaryLine}
                      </p>
                    ) : null}
                  </button>
                </div>

                {isAnswered ? (
                  <div className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    <Check className="size-3" aria-hidden />
                    <span>{t('botHub.needsYou.sent', 'Answer sent')}</span>
                  </div>
                ) : options.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {options.slice(0, 4).map((option) => (
                      <Button
                        key={option.label}
                        type="button"
                        size="xs"
                        variant={option.recommended ? 'default' : 'outline'}
                        disabled={isSubmitting}
                        onClick={() => void handleQuickReply(card, option.label)}
                        className="h-6 max-w-full px-2 text-[11px]"
                        title={option.detail ?? option.label}
                      >
                        <span className="truncate">{option.label}</span>
                      </Button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => onSelectEntry(entry)}
                      className="h-6 px-2 text-[11px]"
                    >
                      {multiDecision
                        ? t('botHub.needsYou.answerQuestions', 'Answer questions')
                        : t('botTasks.row.answer', 'Answer')}
                    </Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : null}
    </section>
  )
})
