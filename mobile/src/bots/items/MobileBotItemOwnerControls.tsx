import { Text, View } from 'react-native'
import type { ExecutionHostId } from '../../../../src/shared/execution-host/execution-host'
import type { Bot } from '../../../../src/shared/bot-types'
import type { BotChatTreeWorker } from '../../../../src/shared/bots/chat-tree/bot-chat-tree'
import type { BotItem } from '../../../../src/shared/bots/items/bot-items'
import { ListRow } from '../../components/list/ListRow'
import type { ToastContent } from '../../components/feedback/toast-content'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import { MobileBotAvatar } from '../avatars/MobileBotAvatar'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import type { PhoneBot } from '../core/host-bots-operations'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { OpenBotItemFileOptions } from './bot-item-file-open'
import { MobileBotItemEditSheet } from './MobileBotItemEditSheet'
import { MobileBotItemReassignSheet } from './MobileBotItemReassignSheet'
import type { BotItemSheet } from './MobileBotItemSheets'
import type { PhoneBotItemStepper } from './use-phone-bot-item-walk'

export type MobileBotItemPageProps = {
  client: RpcClient | null
  /** The paired and execution host the item lives on; two hosts can hold the same bot and item ids. */
  hostKey: string
  /** That host's id, which the bot folder's file and skill reads go through. */
  hostId: string
  executionHost?: ExecutionHostId
  bot: Pick<
    PhoneBot,
    'id' | 'name' | 'folderWorkspaceId' | 'agent' | 'avatar' | 'avatarColor' | 'avatarOutfit'
  > &
    Pick<Bot, 'shareViewer'>
  uid: string
  /** Up and down through the list the item opened from; null when it opened from elsewhere. */
  stepper: PhoneBotItemStepper | null
  /** An item as the list shows it, drawn at once while its page is read; null when it isn't listed. */
  rowOf: (uid: string) => BotItem | null
  /** It changed since the owner last looked. */
  isNew: (row: BotItem) => boolean
  showToast: (toast: string | ToastContent) => void
  reads: number
  online: boolean
  hostName: string
  /** Opened with no list behind it, so Back names none. */
  direct?: boolean
  onBack: () => void
  setSheet: (sheet: BotItemSheet) => void
  onOpenChat: (item: BotItem, chatId?: string) => void
  onOpenWorker: (worker: BotChatTreeWorker) => void
  onOpenFile: (path: string, options?: OpenBotItemFileOptions) => void
  /** The docked box's height, so a toast sits just above it. */
  onCommentBoxHeight: (height: number) => void
  /** What its parent keeps clear under the page; left out in a sheet, which lifts the page for the keyboard. */
  roomBelow?: number
  /** Show the machine name beside the assigned bot (multi-machine Tasks view). */
  showMachineBadge?: boolean
  /** All bots across all machines for same-host reassign and cross-host move. */
  allBotTargets?: readonly MobileBotTarget[]
  /** Called after an inline edit or reassign succeeds so parent lists refresh. */
  onItemMutated?: () => void
  /** Called after a cross-machine move creates the replacement item on another host. */
  onItemMovedAcrossHosts?: (createdItem: BotItem, target: MobileBotTarget) => void
}

type BotLike = Pick<
  PhoneBot,
  'id' | 'name' | 'folderWorkspaceId' | 'agent' | 'avatar' | 'avatarColor' | 'avatarOutfit'
>

export function MobileBotItemAssigneeRow({
  item,
  bot,
  hostName,
  showMachineBadge,
  canPick,
  disabled,
  onPress
}: {
  item: BotItem
  bot: BotLike
  hostName: string
  showMachineBadge: boolean
  canPick: boolean
  disabled: boolean
  onPress: () => void
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <ListRow
      testID="bot-item-assignee-row"
      title={t('bots.items.field.assignedTo', 'Assigned to')}
      accessory={
        <View style={styles.value}>
          <MobileBotAvatar avatar={mobileBotAvatarSource(bot)} size={16} />
          <Text style={styles.valueText} numberOfLines={1}>
            {item.owner.name ?? bot.name}
          </Text>
          {showMachineBadge ? (
            <View style={styles.machineBadge}>
              <Text style={styles.machineBadgeText} numberOfLines={1}>
                {hostName}
              </Text>
            </View>
          ) : null}
        </View>
      }
      picker={canPick}
      disabled={disabled}
      onPress={canPick ? onPress : undefined}
    />
  )
}

export function MobileBotItemOwnerSheets({
  item,
  bot,
  hostKey,
  hostName,
  client,
  allBotTargets,
  canSameHostReassign,
  editOpen,
  reassignOpen,
  onCloseEdit,
  onCloseReassign,
  onMutated,
  onMovedAcrossHosts,
  showToast
}: {
  item: BotItem
  bot: BotLike
  hostKey: string
  hostName: string
  client: RpcClient | null
  allBotTargets: readonly MobileBotTarget[]
  canSameHostReassign: boolean
  editOpen: boolean
  reassignOpen: boolean
  onCloseEdit: () => void
  onCloseReassign: () => void
  onMutated: () => void
  onMovedAcrossHosts?: (createdItem: BotItem, target: MobileBotTarget) => void
  showToast: (message: string) => void
}): React.JSX.Element {
  return (
    <>
      <MobileBotItemEditSheet
        visible={editOpen}
        item={item}
        botId={bot.id}
        client={client}
        hostName={hostName}
        onClose={onCloseEdit}
        onSaved={onMutated}
        showToast={showToast}
      />
      {allBotTargets.length > 0 ? (
        <MobileBotItemReassignSheet
          visible={reassignOpen}
          item={item}
          sourceHostKey={hostKey}
          sourceHostName={hostName}
          sourceBotId={bot.id}
          sourceBotName={item.owner.name ?? bot.name}
          sourceClient={client}
          allBotTargets={allBotTargets}
          canSameHostReassign={canSameHostReassign}
          onClose={onCloseReassign}
          onReassigned={onMutated}
          onMovedAcrossHosts={onMovedAcrossHosts}
          showToast={showToast}
        />
      ) : null}
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  value: { flexDirection: 'row', alignItems: 'center', gap: spacing.xsm, maxWidth: 220 },
  valueText: { ...type.rowValue, color: colors.textSecondary, flexShrink: 1 },
  machineBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.mark,
    backgroundColor: colors.bgRaised
  },
  machineBadgeText: { ...type.footnote, color: colors.textMuted, maxWidth: 88 }
}))
