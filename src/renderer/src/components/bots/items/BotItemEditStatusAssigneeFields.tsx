import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { botRefKey } from '@/lib/bot-hosts'
import type { Bot } from '../../../../../shared/bot-types'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import {
  BOT_ITEM_LIMITS,
  formatBotItemNumber,
  type BotItem,
  type BotItemStatus
} from '../../../../../shared/bots/items/bot-items'
import { botItemOwnerAssigneeLabel } from './BotItemAssigneeMenu'
import { botItemStatusName } from './status/bot-item-status-name'

export const BOT_ITEM_OWNER_ASSIGNEE_VALUE = '__owner__'

export function BotItemEditStatusAssigneeFields({
  bot,
  item,
  status,
  statuses,
  onStatusChange,
  waitNote,
  onWaitNoteChange,
  closeReason,
  onCloseReasonChange,
  assigneeValue,
  onAssigneeChange,
  showReassignControl,
  canReassign,
  sameHostBots,
  remoteBots,
  hostLabels,
  selectedRemoteBot,
  isClosing,
  hasActiveWork
}: {
  bot: Bot
  item: BotItem
  status: BotItemStatus
  statuses: readonly BotItemStatus[]
  onStatusChange: (status: BotItemStatus) => void
  waitNote: string
  onWaitNoteChange: (note: string) => void
  closeReason: string
  onCloseReasonChange: (reason: string) => void
  assigneeValue: string
  onAssigneeChange: (value: string) => void
  showReassignControl: boolean
  canReassign: boolean
  sameHostBots: readonly Bot[]
  remoteBots: readonly Bot[]
  hostLabels: ReadonlyMap<ExecutionHostId, string>
  selectedRemoteBot: Bot | null
  isClosing: boolean
  hasActiveWork: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const isCrossHostMove = selectedRemoteBot !== null

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bot-item-edit-status" className="text-xs font-medium text-foreground">
            {t('bots.items.field.status', 'Status')}
          </label>
          <select
            id="bot-item-edit-status"
            data-testid="bot-item-edit-status-select"
            value={status}
            onChange={(e) => onStatusChange(e.target.value as BotItemStatus)}
            disabled={isCrossHostMove}
            className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs focus:border-primary focus:outline-none disabled:opacity-50"
          >
            {statuses.map((candidate) => (
              <option key={candidate} value={candidate}>
                {botItemStatusName(candidate, t)}
              </option>
            ))}
          </select>
        </div>

        {showReassignControl ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bot-item-edit-assignee" className="text-xs font-medium text-foreground">
              {t('bots.items.field.assignedTo', 'Assigned to')}
            </label>
            <select
              id="bot-item-edit-assignee"
              data-testid="bot-item-edit-assignee-select"
              value={assigneeValue}
              onChange={(e) => onAssigneeChange(e.target.value)}
              className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs focus:border-primary focus:outline-none"
            >
              {canReassign ? (
                <option value={BOT_ITEM_OWNER_ASSIGNEE_VALUE}>
                  {botItemOwnerAssigneeLabel(bot, t)}
                </option>
              ) : null}
              <optgroup
                label={hostLabels.get(bot.hostId) ?? t('bots.items.thisComputer', 'This computer')}
              >
                {sameHostBots.map((candidate) => (
                  <option
                    key={botRefKey(candidate)}
                    value={`bot:${candidate.hostId}:${candidate.id}`}
                    disabled={!canReassign && candidate.id !== item.owner.botId}
                  >
                    {candidate.name}
                    {candidate.paused ? ` (${t('bots.items.assignee.paused', 'Paused')})` : ''}
                  </option>
                ))}
              </optgroup>
              {remoteBots.length > 0 ? (
                <optgroup label={t('botTasks.move.otherMachines', 'Other machines')}>
                  {remoteBots.map((candidate) => {
                    const label = hostLabels.get(candidate.hostId) ?? candidate.hostId
                    return (
                      <option
                        key={botRefKey(candidate)}
                        value={`bot:${candidate.hostId}:${candidate.id}`}
                      >
                        {candidate.name} · {label}
                      </option>
                    )
                  })}
                </optgroup>
              ) : null}
            </select>
          </div>
        ) : null}
      </div>

      {status === 'waiting' && !isCrossHostMove ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bot-item-edit-wait-note" className="text-xs font-medium text-foreground">
            {t('bots.items.wait.placeholder', 'Waiting on')}
          </label>
          <Input
            id="bot-item-edit-wait-note"
            data-testid="bot-item-edit-wait-note"
            value={waitNote}
            onChange={(e) => onWaitNoteChange(e.target.value)}
            maxLength={BOT_ITEM_LIMITS.wait}
            placeholder={t('botTasks.edit.waitNotePlaceholder', 'What is this task waiting on?')}
            required
          />
        </div>
      ) : null}

      {isClosing && !isCrossHostMove ? (
        <div className="flex flex-col gap-2">
          {hasActiveWork ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                {t(
                  'botTasks.edit.activeWorkWarning',
                  'This task has active linked workers or automations. Closing will notify the bot to stop or wrap them up.'
                )}
              </span>
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="bot-item-edit-close-reason"
              className="text-xs font-medium text-foreground"
            >
              {status === 'canceled'
                ? t('botTasks.closeConfirm.cancelReasonLabel', 'Reason (optional)')
                : t('botTasks.closeConfirm.doneNoteLabel', 'Close note (optional)')}
            </label>
            <Input
              id="bot-item-edit-close-reason"
              value={closeReason}
              onChange={(e) => onCloseReasonChange(e.target.value)}
              maxLength={BOT_ITEM_LIMITS.doneMeans}
              placeholder={
                status === 'canceled'
                  ? t(
                      'botTasks.closeConfirm.cancelReasonPlaceholder',
                      'Why is this being canceled?'
                    )
                  : t('botTasks.closeConfirm.doneNotePlaceholder', 'Optional summary or note…')
              }
            />
          </div>
        </div>
      ) : null}

      {isCrossHostMove && selectedRemoteBot ? (
        <p className="rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {t(
            'botTasks.move.confirmLine',
            'Move {{number}} to {{bot}} on {{host}}? Creates a new task there and cancels this one.',
            {
              number: formatBotItemNumber(item.number),
              bot: selectedRemoteBot.name,
              host: hostLabels.get(selectedRemoteBot.hostId) ?? selectedRemoteBot.hostId
            }
          )}
        </p>
      ) : null}
    </>
  )
}
