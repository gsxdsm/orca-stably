import { useState } from 'react'
import {
  ArrowRightLeft,
  CircleCheck,
  CircleSlash,
  Eye,
  Pencil,
  RotateCcw
} from 'lucide-react-native'
import {
  formatBotItemNumber,
  isOpenBotItemStatus,
  type BotItem,
  type BotItemStatus
} from '../../../../src/shared/bots/items/bot-items'
import type { ToastContent } from '../../components/feedback/toast-content'
import { ActionSheetModal, type ActionSheetAction } from '../../components/sheets/ActionSheetModal'
import { ConfirmModal } from '../../components/sheets/ConfirmModal'
import { HostStatusGatesContext } from '../../components/host-connection/host-protocol-gates-context'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { useHostStatusGates } from '../../transport/connection/host-status-gates'
import {
  countActiveBotItemWork,
  formatActiveBotItemWorkMessage
} from '../items/bot-item-active-work'
import { MobileBotItemEditSheet } from '../items/MobileBotItemEditSheet'
import { MobileBotItemReassignSheet } from '../items/MobileBotItemReassignSheet'
import { useBotItemMoves } from '../items/use-bot-item-moves'
import type { MobileBotTarget } from './all-mobile-bot-targets'
import type { BotTaskRowEntry } from './bot-tasks-filter'

/**
 * Long-press quick action host for a task row in the multi-machine Bot Tasks screen:
 * Open, Mark done / Cancel (with active-work confirmation), Reopen, Edit, and Reassign.
 */
export function MobileBotTaskRowActionSheet({
  entry,
  allBotTargets,
  onClose,
  onOpen,
  onMutated,
  onMovedAcrossHosts,
  showToast
}: {
  entry: BotTaskRowEntry | null
  allBotTargets: readonly MobileBotTarget[]
  onClose: () => void
  onOpen: (entry: BotTaskRowEntry) => void
  onMutated: () => void
  onMovedAcrossHosts: (createdItem: BotItem, target: MobileBotTarget) => void
  showToast: (toast: string | ToastContent) => void
}): React.JSX.Element | null {
  if (!entry) {
    return null
  }
  return (
    <RowActionSheetInner
      entry={entry}
      allBotTargets={allBotTargets}
      onClose={onClose}
      onOpen={onOpen}
      onMutated={onMutated}
      onMovedAcrossHosts={onMovedAcrossHosts}
      showToast={showToast}
    />
  )
}

function RowActionSheetInner({
  entry,
  allBotTargets,
  onClose,
  onOpen,
  onMutated,
  onMovedAcrossHosts,
  showToast
}: {
  entry: BotTaskRowEntry
  allBotTargets: readonly MobileBotTarget[]
  onClose: () => void
  onOpen: (entry: BotTaskRowEntry) => void
  onMutated: () => void
  onMovedAcrossHosts: (createdItem: BotItem, target: MobileBotTarget) => void
  showToast: (toast: string | ToastContent) => void
}): React.JSX.Element {
  const { target } = entry
  const gates = useHostStatusGates({
    hostId: target.pairedHostId,
    client: target.client,
    connState: target.online ? 'connected' : 'disconnected'
  })
  return (
    <HostStatusGatesContext.Provider value={gates}>
      <RowActionSheetBound
        entry={entry}
        allBotTargets={allBotTargets}
        onClose={onClose}
        onOpen={onOpen}
        onMutated={onMutated}
        onMovedAcrossHosts={onMovedAcrossHosts}
        showToast={showToast}
      />
    </HostStatusGatesContext.Provider>
  )
}

function RowActionSheetBound({
  entry,
  allBotTargets,
  onClose,
  onOpen,
  onMutated,
  onMovedAcrossHosts,
  showToast
}: {
  entry: BotTaskRowEntry
  allBotTargets: readonly MobileBotTarget[]
  onClose: () => void
  onOpen: (entry: BotTaskRowEntry) => void
  onMutated: () => void
  onMovedAcrossHosts: (createdItem: BotItem, target: MobileBotTarget) => void
  showToast: (toast: string | ToastContent) => void
}): React.JSX.Element {
  const t = useMobileTranslation()
  const { target, item } = entry
  const [subModal, setSubModal] = useState<
    null | 'edit' | 'reassign' | { kind: 'confirm-close'; to: 'done' | 'canceled' }
  >(null)
  const moves = useBotItemMoves({
    client: target.client,
    hostKey: target.hostKey,
    hostName: target.hostName,
    showToast
  })

  const runMove = (to: BotItemStatus) => {
    void moves.move([item], to).then((ok) => {
      if (ok) {
        onMutated()
      }
      onClose()
    })
  }

  const requestClose = (to: 'done' | 'canceled') => {
    if (countActiveBotItemWork(item).total > 0) {
      setSubModal({ kind: 'confirm-close', to })
      return
    }
    runMove(to)
  }

  const open = isOpenBotItemStatus(item.status)
  const canMutate = target.online && target.client !== null
  const hasOtherTargets = allBotTargets.some(
    (candidate) =>
      candidate.key !== target.key && (candidate.hostKey === target.hostKey || candidate.online)
  )

  const actions: ActionSheetAction[] = [
    {
      id: 'open',
      label: t('bots.items.menu.openTask', 'Open task'),
      icon: Eye,
      closeBeforePress: true,
      onPress: () => {
        onClose()
        onOpen(entry)
      }
    },
    ...(canMutate && open
      ? [
          {
            id: 'done',
            label: t('bots.items.menu.markDone', 'Mark done'),
            icon: CircleCheck,
            closeBeforePress: true,
            onPress: () => requestClose('done')
          }
        ]
      : []),
    ...(canMutate && !open
      ? [
          {
            id: 'reopen',
            label: t('bots.items.menu.reopen', 'Reopen'),
            icon: RotateCcw,
            closeBeforePress: true,
            onPress: () => runMove('planned')
          }
        ]
      : []),
    ...(canMutate
      ? [
          {
            id: 'edit',
            label: t('bots.items.edit.title', 'Edit task'),
            icon: Pencil,
            closeBeforePress: true,
            onPress: () => setSubModal('edit')
          }
        ]
      : []),
    ...(canMutate && open && hasOtherTargets
      ? [
          {
            id: 'reassign',
            label: t('bots.items.reassign.title', 'Reassign task'),
            icon: ArrowRightLeft,
            closeBeforePress: true,
            onPress: () => setSubModal('reassign')
          }
        ]
      : []),
    ...(canMutate && open
      ? [
          {
            id: 'cancel',
            label: t('bots.items.menu.cancelTask', 'Cancel task'),
            icon: CircleSlash,
            destructive: true,
            closeBeforePress: true,
            onPress: () => requestClose('canceled')
          }
        ]
      : [])
  ]

  const confirmClose =
    subModal && typeof subModal === 'object' && subModal.kind === 'confirm-close' ? subModal : null
  const activeWork = confirmClose ? countActiveBotItemWork(item) : null

  return (
    <>
      <ActionSheetModal
        visible={subModal === null}
        title={`${formatBotItemNumber(item.number)} ${item.title}`}
        actions={actions}
        onClose={onClose}
      />
      <MobileBotItemEditSheet
        visible={subModal === 'edit'}
        item={item}
        botId={target.bot.id}
        client={target.client}
        hostName={target.hostName}
        onClose={() => {
          setSubModal(null)
          onClose()
        }}
        onSaved={onMutated}
        showToast={showToast}
      />
      <MobileBotItemReassignSheet
        visible={subModal === 'reassign'}
        item={item}
        sourceHostKey={target.hostKey}
        sourceHostName={target.hostName}
        sourceBotId={target.bot.id}
        sourceBotName={item.owner.name ?? target.bot.name}
        sourceClient={target.client}
        allBotTargets={allBotTargets}
        canSameHostReassign
        onClose={() => {
          setSubModal(null)
          onClose()
        }}
        onReassigned={onMutated}
        onMovedAcrossHosts={(createdItem, nextTarget) => {
          onMovedAcrossHosts(createdItem, nextTarget)
          setSubModal(null)
          onClose()
        }}
        showToast={showToast}
      />
      <ConfirmModal
        visible={confirmClose !== null}
        title={
          confirmClose?.to === 'done'
            ? t('bots.items.closeConfirm.doneTitle', 'Mark done with active work?')
            : t('bots.items.closeConfirm.cancelTitle', 'Cancel task with active work?')
        }
        message={
          confirmClose && activeWork
            ? formatActiveBotItemWorkMessage(confirmClose.to, activeWork, t)
            : ''
        }
        cancelLabel={t('bots.items.closeConfirm.keepOpen', 'Keep open')}
        confirmLabel={
          confirmClose?.to === 'done'
            ? t('bots.items.menu.markDone', 'Mark done')
            : t('bots.items.menu.cancelTask', 'Cancel task')
        }
        destructive={confirmClose?.to === 'canceled'}
        onConfirm={() => {
          if (confirmClose) {
            const { to } = confirmClose
            setSubModal(null)
            runMove(to)
          }
        }}
        onCancel={() => {
          setSubModal(null)
          onClose()
        }}
      />
    </>
  )
}
