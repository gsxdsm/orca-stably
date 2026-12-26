import React, { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useBots, useHostBots } from '@/lib/bot-catalog'
import { callBotRpc } from '@/lib/bot-hosts'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOTS_ITEM_OWNER_ADD_CAPABILITY,
  BOTS_ITEM_OWNER_EDIT_CAPABILITY,
  BOTS_ITEM_REASSIGN_CAPABILITY,
  BOTS_ITEM_WAITING_CAPABILITY
} from '../../../../../shared/bot-runtime-capabilities'
import {
  BOT_ITEM_LIMITS,
  botItemAssignee,
  botItemPickerStatuses,
  formatBotItemNumber,
  isOpenBotItemStatus,
  type BotItem,
  type BotItemStatus
} from '../../../../../shared/bots/items/bot-items'
import { botHostTakes } from '../hosts/bot-host-capability'
import { botErrorMessage } from '../core/bot-presentation'
import { useBotHostLabels } from '../hosts/use-bot-host-label'
import {
  BOT_ITEM_OWNER_ASSIGNEE_VALUE,
  BotItemEditStatusAssigneeFields
} from './BotItemEditStatusAssigneeFields'
import { countActiveBotItemWork } from './bot-item-close-work'
import { moveBotItemAcrossHosts } from './bot-item-cross-host-move'
import { editBotItem } from './bot-item-owner-writes'
import { rereadBotItemView } from './use-bot-item-view'
import { rereadBotItems, setBotItemsStatus } from './list/use-bot-items'

function initialAssigneeValue(bot: Bot, item: BotItem): string {
  const assignee = botItemAssignee(item)
  return assignee.kind === 'owner'
    ? BOT_ITEM_OWNER_ASSIGNEE_VALUE
    : `bot:${bot.hostId}:${assignee.botId}`
}

export function BotItemEditDialog({
  open,
  onOpenChange,
  bot,
  item,
  onSaved,
  onMoved
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  bot: Bot
  item: BotItem
  onSaved?: (item: BotItem) => void
  onMoved?: (created: { bot: Bot; item: BotItem }) => void
}): React.JSX.Element {
  const t = useTranslate()
  const hostBots = useHostBots(bot.hostId)
  const allBots = useBots()
  const canEditFields = botHostTakes(bot, BOTS_ITEM_OWNER_EDIT_CAPABILITY)
  const canWaiting = botHostTakes(bot, BOTS_ITEM_WAITING_CAPABILITY)
  const canReassign = botHostTakes(bot, BOTS_ITEM_REASSIGN_CAPABILITY)

  const sameHostBots = useMemo(
    () => (hostBots.some((candidate) => candidate.id === bot.id) ? hostBots : [bot, ...hostBots]),
    [bot, hostBots]
  )
  const remoteBots = useMemo(
    () =>
      allBots.filter(
        (candidate) =>
          candidate.hostId !== bot.hostId && botHostTakes(candidate, BOTS_ITEM_OWNER_ADD_CAPABILITY)
      ),
    [allBots, bot.hostId]
  )
  const hostLabels = useBotHostLabels(
    useMemo(
      () => [bot.hostId, ...remoteBots.map((candidate) => candidate.hostId)],
      [bot.hostId, remoteBots]
    )
  )

  const defaultAssignee = initialAssigneeValue(bot, item)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description ?? '')
  const [doneMeans, setDoneMeans] = useState(item.doneMeans ?? '')
  const [status, setStatus] = useState<BotItemStatus>(item.status)
  const [waitNote, setWaitNote] = useState(item.wait?.text ?? '')
  const [closeReason, setCloseReason] = useState('')
  const [assigneeValue, setAssigneeValue] = useState(defaultAssignee)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setTitle(item.title)
      setDescription(item.description ?? '')
      setDoneMeans(item.doneMeans ?? '')
      setStatus(item.status)
      setWaitNote(item.wait?.text ?? '')
      setCloseReason('')
      setAssigneeValue(initialAssigneeValue(bot, item))
    }
  }, [open, bot, item])

  const trimmedTitle = title.trim()
  const trimmedWaitNote = waitNote.trim()
  const trimmedCloseReason = closeReason.trim()
  const fieldsChanged =
    canEditFields &&
    (trimmedTitle !== item.title ||
      description !== (item.description ?? '') ||
      doneMeans !== (item.doneMeans ?? ''))
  const statusChanged =
    status !== item.status || (status === 'waiting' && trimmedWaitNote !== (item.wait?.text ?? ''))
  const assigneeChanged = assigneeValue !== defaultAssignee

  const selectedRemoteBot = useMemo(
    () =>
      remoteBots.find((candidate) => `bot:${candidate.hostId}:${candidate.id}` === assigneeValue) ??
      null,
    [remoteBots, assigneeValue]
  )
  const isCrossHostMove = selectedRemoteBot !== null
  const isClosing = isOpenBotItemStatus(item.status) && (status === 'done' || status === 'canceled')
  const activeWork = useMemo(() => countActiveBotItemWork(item), [item])
  const waitNoteInvalid = status === 'waiting' && !trimmedWaitNote
  const hasChanges = fieldsChanged || statusChanged || assigneeChanged
  const canSubmit = Boolean(trimmedTitle) && hasChanges && !waitNoteInvalid && !saving
  const statuses = useMemo(() => botItemPickerStatuses(canWaiting), [canWaiting])
  const showReassignControl =
    isOpenBotItemStatus(item.status) && (canReassign || remoteBots.length > 0)

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSubmit) {
      return
    }
    setSaving(true)
    try {
      let latestItem = item
      if (fieldsChanged) {
        const edited = await editBotItem(bot, item.uid, {
          expectedVersion: item.version,
          ...(trimmedTitle !== item.title ? { title: trimmedTitle } : {}),
          ...(description !== (item.description ?? '') ? { description } : {}),
          ...(doneMeans !== (item.doneMeans ?? '') ? { doneMeans } : {})
        })
        latestItem = edited.item
      }

      if (isCrossHostMove && selectedRemoteBot) {
        const sourceHostLabel =
          hostLabels.get(bot.hostId) ?? t('bots.items.thisComputer', 'This computer')
        const targetHostLabel = hostLabels.get(selectedRemoteBot.hostId) ?? selectedRemoteBot.hostId
        const moved = await moveBotItemAcrossHosts({
          sourceBot: bot,
          sourceHostLabel,
          targetBot: selectedRemoteBot,
          targetHostLabel,
          item: latestItem
        })
        rereadBotItems(bot, [item.uid])
        rereadBotItems(selectedRemoteBot, [moved.item.uid])
        toast.success(
          t('botTasks.move.success', 'Moved to {{bot}} on {{host}} ({{number}}).', {
            bot: selectedRemoteBot.name,
            host: targetHostLabel,
            number: formatBotItemNumber(moved.item.number)
          })
        )
        onOpenChange(false)
        onMoved?.({ bot: selectedRemoteBot, item: moved.item })
        return
      }

      if (statusChanged) {
        const statusNote =
          status === 'waiting'
            ? trimmedWaitNote
            : status === 'done' || status === 'canceled'
              ? trimmedCloseReason || undefined
              : undefined
        await setBotItemsStatus(bot, [item.uid], status, statusNote)
      }

      if (assigneeChanged && canReassign) {
        const assignee =
          assigneeValue === BOT_ITEM_OWNER_ASSIGNEE_VALUE
            ? ({ kind: 'owner' } as const)
            : ({
                kind: 'bot',
                botId: assigneeValue.slice(`bot:${bot.hostId}:`.length)
              } as const)
        await callBotRpc(bot, 'bots.items.owner.reassign', {
          botId: bot.id,
          item: item.uid,
          assignee
        })
      }

      rereadBotItemView(bot, item.uid)
      rereadBotItems(bot, [item.uid])
      onSaved?.(latestItem)
      onOpenChange(false)
    } catch (error: unknown) {
      toast.error(botErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px]" data-testid="bot-item-edit-dialog">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle>{t('botTasks.edit.title', 'Edit task')}</DialogTitle>
            <DialogDescription>
              {t(
                'botTasks.edit.descriptionFull',
                'Update title, details, status, or assigned bot.'
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex flex-col gap-3">
            {canEditFields ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="bot-item-edit-title"
                    className="text-xs font-medium text-foreground"
                  >
                    {t('botTasks.field.title', 'Title')}
                  </label>
                  <Input
                    id="bot-item-edit-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={BOT_ITEM_LIMITS.title}
                    required
                    autoFocus
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="bot-item-edit-description"
                    className="text-xs font-medium text-foreground"
                  >
                    {t('botTasks.field.details', 'Details / instructions')}
                  </label>
                  <Textarea
                    id="bot-item-edit-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={BOT_ITEM_LIMITS.description}
                    rows={3}
                    placeholder={t(
                      'botTasks.field.detailsPlaceholder',
                      'Context, links, or instructions for the bot…'
                    )}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="bot-item-edit-done-means"
                    className="text-xs font-medium text-foreground"
                  >
                    {t('bots.items.field.doneMeans', 'Done means')}
                  </label>
                  <Input
                    id="bot-item-edit-done-means"
                    value={doneMeans}
                    onChange={(e) => setDoneMeans(e.target.value)}
                    maxLength={BOT_ITEM_LIMITS.doneMeans}
                    placeholder={t(
                      'botTasks.field.doneMeansPlaceholder',
                      'What needs to be true to mark this Done…'
                    )}
                  />
                </div>
              </>
            ) : null}

            <BotItemEditStatusAssigneeFields
              bot={bot}
              item={item}
              status={status}
              statuses={statuses}
              onStatusChange={setStatus}
              waitNote={waitNote}
              onWaitNoteChange={setWaitNote}
              closeReason={closeReason}
              onCloseReasonChange={setCloseReason}
              assigneeValue={assigneeValue}
              onAssigneeChange={setAssigneeValue}
              showReassignControl={showReassignControl}
              canReassign={canReassign}
              sameHostBots={sameHostBots}
              remoteBots={remoteBots}
              hostLabels={hostLabels}
              selectedRemoteBot={selectedRemoteBot}
              isClosing={isClosing}
              hasActiveWork={activeWork.total > 0}
            />
          </div>
          <DialogFooter className="mt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              variant={
                status === 'canceled' && isClosing && !isCrossHostMove ? 'destructive' : 'default'
              }
              data-testid="bot-item-edit-submit"
            >
              {saving
                ? t('common.saving', 'Saving…')
                : isCrossHostMove
                  ? t('botTasks.move.confirm', 'Move task')
                  : isClosing
                    ? status === 'canceled'
                      ? t('botTasks.closeConfirm.confirmCancel', 'Cancel task')
                      : t('botTasks.closeConfirm.confirmDone', 'Mark Done')
                    : t('common.save', 'Save changes')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
