import React, { useCallback, useMemo, useState } from 'react'
import { Check, MoreHorizontal, Pencil, RotateCcw, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../../shared/bot-types'
import { BOTS_ITEM_WAITING_CAPABILITY } from '../../../../../shared/bot-runtime-capabilities'
import {
  isOpenBotItemStatus,
  type BotItem,
  type BotItemStatus
} from '../../../../../shared/bots/items/bot-items'
import { botHostTakes } from '../hosts/bot-host-capability'
import { botErrorMessage } from '../core/bot-presentation'
import { BotItemCloseConfirmDialog, type PendingBotItemClose } from './BotItemCloseConfirmDialog'
import { BotItemEditDialog } from './BotItemEditDialog'
import { BotItemStatusIcon } from './status/BotItemStatusIcon'
import { useBotItemStatusNotes } from './status/BotItemStatusNoteDialog'
import { countActiveBotItemWork } from './bot-item-close-work'
import { botItemPickName } from './status/bot-item-status-name'
import { rereadBotItemView } from './use-bot-item-view'
import { rereadBotItems, setBotItemsStatus } from './list/use-bot-items'

export type BotTaskQuickActionHandlers = {
  edit: (bot: Bot, item: BotItem) => void
  setStatus: (bot: Bot, item: BotItem, to: BotItemStatus) => void
  markDone: (bot: Bot, item: BotItem) => void
  cancel: (bot: Bot, item: BotItem) => void
  reopen: (bot: Bot, item: BotItem, to?: 'working' | 'planned') => void
}

type ActiveTarget = { bot: Bot; item: BotItem }
type PendingCloseTarget = PendingBotItemClose & { bot: Bot }

/** Hosts the shared Edit, Waiting-note, and active-work Close-confirm dialogs for a task list. */
export function useBotTaskQuickActions(options?: {
  onMoved?: (created: { bot: Bot; item: BotItem }) => void
}): {
  actions: BotTaskQuickActionHandlers
  dialogs: React.JSX.Element
} {
  const [editing, setEditing] = useState<ActiveTarget | null>(null)
  const [waitingBot, setWaitingBot] = useState<Bot | null>(null)
  const [pendingClose, setPendingClose] = useState<PendingCloseTarget | null>(null)
  const [closingBusy, setClosingBusy] = useState(false)

  const applyStatus = useCallback(
    async (bot: Bot, item: BotItem, to: BotItemStatus, note?: string): Promise<void> => {
      try {
        await setBotItemsStatus(bot, [item.uid], to, note)
        rereadBotItemView(bot, item.uid)
        rereadBotItems(bot, [item.uid])
      } catch (error: unknown) {
        toast.error(botErrorMessage(error))
      }
    },
    []
  )

  const notes = useBotItemStatusNotes((items, to, note) => {
    const targetItem = items[0]
    if (!waitingBot || !targetItem) {
      return
    }
    void applyStatus(waitingBot, targetItem, to, note)
  })

  const setStatus = useCallback(
    (bot: Bot, item: BotItem, to: BotItemStatus) => {
      if (to === 'waiting') {
        setWaitingBot(bot)
        notes.move([item], 'waiting')
        return
      }
      if (
        (to === 'done' || to === 'canceled') &&
        isOpenBotItemStatus(item.status) &&
        countActiveBotItemWork(item).total > 0
      ) {
        setPendingClose({ bot, item, status: to })
        return
      }
      void applyStatus(bot, item, to)
    },
    [applyStatus, notes]
  )

  const actions = useMemo<BotTaskQuickActionHandlers>(
    () => ({
      edit: (bot, item) => setEditing({ bot, item }),
      setStatus,
      markDone: (bot, item) => setStatus(bot, item, 'done'),
      cancel: (bot, item) => setStatus(bot, item, 'canceled'),
      reopen: (bot, item, to = 'working') => setStatus(bot, item, to)
    }),
    [setStatus]
  )

  const dialogs = (
    <>
      {editing ? (
        <BotItemEditDialog
          open={editing !== null}
          onOpenChange={(open) => {
            if (!open) {
              setEditing(null)
            }
          }}
          bot={editing.bot}
          item={editing.item}
          onMoved={options?.onMoved}
        />
      ) : null}
      {notes.dialog}
      <BotItemCloseConfirmDialog
        pending={pendingClose}
        busy={closingBusy}
        onCancel={() => setPendingClose(null)}
        onConfirm={(reason) => {
          if (!pendingClose || closingBusy) {
            return
          }
          const target = pendingClose
          setClosingBusy(true)
          void applyStatus(target.bot, target.item, target.status, reason).finally(() => {
            setClosingBusy(false)
            setPendingClose(null)
          })
        }}
      />
    </>
  )

  return { actions, dialogs }
}

const OPEN_QUICK_STATUSES: readonly BotItemStatus[] = ['working', 'waiting', 'planned', 'needs_you']

/** Hover / keyboard-accessible quick actions + overflow menu for a single task row. */
export function BotTaskRowActionsMenu({
  bot,
  item,
  actions,
  disabled = false,
  alwaysVisible = false
}: {
  bot: Bot
  item: BotItem
  actions: BotTaskQuickActionHandlers
  disabled?: boolean
  alwaysVisible?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const [menuOpen, setMenuOpen] = useState(false)
  const open = isOpenBotItemStatus(item.status)
  const supportsWaiting = botHostTakes(bot, BOTS_ITEM_WAITING_CAPABILITY)
  const quickStatuses = supportsWaiting
    ? OPEN_QUICK_STATUSES
    : OPEN_QUICK_STATUSES.filter((status) => status !== 'waiting')

  const stop = (event: React.SyntheticEvent): void => {
    event.stopPropagation()
  }

  return (
    <div
      onClick={stop}
      onKeyDown={stop}
      className={cn(
        'flex shrink-0 items-center gap-0.5 transition-opacity',
        alwaysVisible || menuOpen
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
      )}
    >
      {open ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={disabled}
          className="size-6 text-muted-foreground hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-400"
          title={t('botTasks.action.markDone', 'Mark Done')}
          aria-label={t('botTasks.action.markDone', 'Mark Done')}
          data-testid={`bot-task-row-done-${item.number}`}
          onClick={() => actions.markDone(bot, item)}
        >
          <Check className="size-3.5" aria-hidden />
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={disabled}
          className="size-6 text-muted-foreground hover:text-foreground"
          title={t('botTasks.action.reopen', 'Reopen')}
          aria-label={t('botTasks.action.reopen', 'Reopen')}
          data-testid={`bot-task-row-reopen-${item.number}`}
          onClick={() => actions.reopen(bot, item)}
        >
          <RotateCcw className="size-3" aria-hidden />
        </Button>
      )}

      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={disabled}
            className="size-6 text-muted-foreground hover:text-foreground"
            title={t('botTasks.action.moreActions', 'Task actions')}
            aria-label={t('botTasks.action.moreActions', 'Task actions')}
            data-testid={`bot-task-row-menu-${item.number}`}
          >
            <MoreHorizontal className="size-3.5" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem
            data-testid={`bot-task-menu-edit-${item.number}`}
            onSelect={() => actions.edit(bot, item)}
          >
            <Pencil className="size-3.5" aria-hidden />
            <span>{t('botTasks.edit.button', 'Edit task')}</span>
          </DropdownMenuItem>

          {open ? (
            <>
              <DropdownMenuItem
                data-testid={`bot-task-menu-done-${item.number}`}
                onSelect={() => actions.markDone(bot, item)}
              >
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span>{t('botTasks.action.markDone', 'Mark Done')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid={`bot-task-menu-cancel-${item.number}`}
                className="text-destructive focus:text-destructive"
                onSelect={() => actions.cancel(bot, item)}
              >
                <XCircle className="size-3.5" aria-hidden />
                <span>{t('botTasks.action.cancelTask', 'Cancel task')}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[10px] font-medium text-muted-foreground">
                {t('botTasks.action.changeStatus', 'Status')}
              </DropdownMenuLabel>
              {quickStatuses.map((status) => (
                <DropdownMenuItem
                  key={status}
                  disabled={status === item.status && status !== 'waiting'}
                  onSelect={() => actions.setStatus(bot, item, status)}
                >
                  <span className="flex w-4 justify-center">
                    <BotItemStatusIcon status={status} />
                  </span>
                  <span className="flex-1">{botItemPickName(status, t)}</span>
                  {status === item.status ? <Check className="size-3" aria-hidden /> : null}
                </DropdownMenuItem>
              ))}
            </>
          ) : (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                data-testid={`bot-task-menu-reopen-${item.number}`}
                onSelect={() => actions.reopen(bot, item, 'working')}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>{t('botTasks.action.reopenWorking', 'Reopen (In progress)')}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.reopen(bot, item, 'planned')}>
                <span className="flex w-4 justify-center">
                  <BotItemStatusIcon status="planned" />
                </span>
                <span>{t('botTasks.action.reopenPlanned', 'Reopen as Planned')}</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
