import React, { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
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
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'
import {
  BOT_ITEM_LIMITS,
  formatBotItemNumber,
  isOpenBotItemStatus,
  type BotItem,
  type BotItemStatus
} from '../../../../../shared/bots/items/bot-items'
import { botErrorMessage } from '../core/bot-presentation'
import { useBotItemStatusNotes } from './status/BotItemStatusNoteDialog'
import { countActiveBotItemWork } from './bot-item-close-work'
import { rereadBotItemView } from './use-bot-item-view'
import { rereadBotItems, setBotItemsStatus } from './list/use-bot-items'

export type PendingBotItemClose = {
  item: BotItem
  status: 'done' | 'canceled'
}

/** Wraps a status change handler so closing an item with active linked work asks first. */
export function useBotItemCloseConfirm(
  onApply: (item: BotItem, status: 'done' | 'canceled', reason?: string) => Promise<void>
): {
  confirmClose: (item: BotItem, status: 'done' | 'canceled') => boolean
  dialog: React.JSX.Element
} {
  const [pending, setPending] = useState<PendingBotItemClose | null>(null)
  const [busy, setBusy] = useState(false)

  const confirmClose = (item: BotItem, status: 'done' | 'canceled'): boolean => {
    if (countActiveBotItemWork(item).total === 0) {
      return false
    }
    setPending({ item, status })
    return true
  }

  const dialog = (
    <BotItemCloseConfirmDialog
      pending={pending}
      busy={busy}
      onCancel={() => setPending(null)}
      onConfirm={(reason) => {
        if (!pending || busy) {
          return
        }
        const target = pending
        setBusy(true)
        void onApply(target.item, target.status, reason).finally(() => {
          setBusy(false)
          setPending(null)
        })
      }}
    />
  )

  return { confirmClose, dialog }
}

/** Handles detail-pane status changes with Waiting-note + active-work close confirmation and refresh. */
export function useBotItemDetailStatusActions(
  bot: Bot,
  item: BotItem
): {
  onStatus: (to: BotItemStatus) => void
  dialogs: React.JSX.Element
} {
  const applyStatus = (to: BotItemStatus, note?: string): Promise<void> =>
    setBotItemsStatus(bot, [item.uid], to, note)
      .then(() => {
        rereadBotItemView(bot, item.uid)
        rereadBotItems(bot, [item.uid])
      })
      .catch((error: unknown) => {
        toast.error(botErrorMessage(error))
      })

  const closeConfirm = useBotItemCloseConfirm((_target, status, reason) =>
    applyStatus(status, reason)
  )
  const notes = useBotItemStatusNotes((_items, to, note) => {
    if (
      (to === 'done' || to === 'canceled') &&
      isOpenBotItemStatus(item.status) &&
      closeConfirm.confirmClose(item, to)
    ) {
      return
    }
    void applyStatus(to, note)
  })

  return {
    onStatus: (to) => notes.move([item], to),
    dialogs: (
      <>
        {notes.dialog}
        {closeConfirm.dialog}
      </>
    )
  }
}

export function BotItemCloseConfirmDialog({
  pending,
  busy = false,
  onCancel,
  onConfirm
}: {
  pending: PendingBotItemClose | null
  busy?: boolean
  onCancel: () => void
  onConfirm: (reason?: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [shown, setShown] = useState<PendingBotItemClose | null>(null)
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (pending) {
      setShown(pending)
      setReason('')
    }
  }, [pending])

  const active = shown ? countActiveBotItemWork(shown.item) : null
  const isCancel = shown?.status === 'canceled'

  const workParts: string[] = []
  if (active && active.liveWorkers > 0) {
    workParts.push(
      active.liveWorkers === 1
        ? t('botTasks.closeConfirm.oneWorker', '1 live worker')
        : t('botTasks.closeConfirm.manyWorkers', '{{count}} live workers', {
            count: active.liveWorkers
          })
    )
  }
  if (active && active.activeAutomations > 0) {
    workParts.push(
      active.activeAutomations === 1
        ? t('botTasks.closeConfirm.oneAutomation', '1 active automation')
        : t('botTasks.closeConfirm.manyAutomations', '{{count}} active automations', {
            count: active.activeAutomations
          })
    )
  }

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent
        size="confirm"
        className="max-w-[min(440px,calc(100%-2rem))]"
        data-testid="bot-item-close-confirm-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-amber-500" aria-hidden />
            <span>
              {isCancel
                ? t('botTasks.closeConfirm.cancelTitle', 'Cancel task with active work?')
                : t('botTasks.closeConfirm.doneTitle', 'Mark task done with active work?')}
            </span>
          </DialogTitle>
          {shown ? (
            <DialogDescription className="[overflow-wrap:anywhere]">
              {formatBotItemNumber(shown.item.number)} {shown.item.title}
            </DialogDescription>
          ) : null}
        </DialogHeader>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {t(
            'botTasks.closeConfirm.body',
            'This task still has {{work}} linked. Closing it now will notify the bot to wrap up or stop any remaining linked work.',
            {
              work: workParts.join(' and ') || t('botTasks.closeConfirm.activeWork', 'active work')
            }
          )}
        </p>

        <form
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault()
            if (!busy) {
              onConfirm(reason.trim() || undefined)
            }
          }}
        >
          <label htmlFor="bot-item-close-reason" className="text-xs font-medium text-foreground">
            {isCancel
              ? t('botTasks.closeConfirm.cancelReasonLabel', 'Reason (optional)')
              : t('botTasks.closeConfirm.doneNoteLabel', 'Close note (optional)')}
          </label>
          <Input
            id="bot-item-close-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={BOT_ITEM_LIMITS.doneMeans}
            placeholder={
              isCancel
                ? t('botTasks.closeConfirm.cancelReasonPlaceholder', 'Why is this being canceled?')
                : t('botTasks.closeConfirm.doneNotePlaceholder', 'Optional summary or note…')
            }
            autoFocus
          />
        </form>

        <DialogFooter className="mt-2">
          <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={busy}>
            {t('botTasks.closeConfirm.keepOpen', 'Keep open')}
          </Button>
          <Button
            type="button"
            variant={isCancel ? 'destructive' : 'default'}
            size="sm"
            disabled={busy}
            data-testid="bot-item-close-confirm-submit"
            onClick={() => onConfirm(reason.trim() || undefined)}
          >
            {busy
              ? t('common.saving', 'Saving…')
              : isCancel
                ? t('botTasks.closeConfirm.confirmCancel', 'Cancel task')
                : t('botTasks.closeConfirm.confirmDone', 'Mark Done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
