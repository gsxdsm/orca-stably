import { View } from 'react-native'
import {
  BOT_ITEM_GROUP_IDS,
  type BotItemGroupId
} from '../../../../src/shared/bots/bot-item-groups'
import type { ToastContent } from '../../components/feedback/toast-content'
import { useThemedStyles } from '../../theme/themed-styles'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import { MobileBotItemRow } from '../items/MobileBotItemRow'
import { ItemGroup } from '../items/MobileBotItemsTab'
import type { BotTaskRowEntry } from './bot-tasks-filter'
import { MobileBotTaskInlineAnswers } from './MobileBotTaskInlineAnswers'
import type { SelectedBotTaskItem } from './MobileBotTasksDetailHost'
import { mobileBotTasksScreenStylesSheet } from './mobile-bot-tasks-screen-styles'

/**
 * Grouped multi-machine Bot Tasks list rows with inline Needs-you answers,
 * wide-layout active selection highlight, and long-press quick actions.
 */
export function MobileBotTasksGroupList({
  groups,
  visibleGroupIds,
  isWideLayout,
  selectedItem,
  showMachineBadges,
  now,
  online,
  onSelect,
  onLongPress,
  onAnswered,
  showToast
}: {
  groups: Record<BotItemGroupId, BotTaskRowEntry[]>
  visibleGroupIds: readonly BotItemGroupId[]
  isWideLayout: boolean
  selectedItem: SelectedBotTaskItem | null
  showMachineBadges: boolean
  now: number
  online: boolean
  onSelect: (entry: BotTaskRowEntry) => void
  onLongPress: (entry: BotTaskRowEntry) => void
  onAnswered: () => void
  showToast: (toast: string | ToastContent) => void
}): React.JSX.Element {
  const styles = useThemedStyles(mobileBotTasksScreenStylesSheet)
  return (
    <>
      {BOT_ITEM_GROUP_IDS.filter((id) => visibleGroupIds.includes(id) && groups[id].length > 0).map(
        (id) => {
          const rows = groups[id]
          const entryByUid = new Map(rows.map((row) => [row.compositeKey, row]))
          const syntheticItems = rows.map((row) => ({ ...row.item, uid: row.compositeKey }))
          return (
            <ItemGroup
              key={id}
              id={id}
              items={syntheticItems}
              total={rows.length}
              online={online}
              onMoreClosed={null}
              onCancelAll={null}
              isUnseen={(synthetic) => entryByUid.get(synthetic.uid)?.unseen ?? false}
              renderItem={(synthetic) => {
                const row = entryByUid.get(synthetic.uid)
                if (!row) {
                  return null
                }
                const { compositeKey, item, target, unseen } = row
                const isSelected =
                  isWideLayout &&
                  selectedItem?.target.key === target.key &&
                  selectedItem.uid === item.uid
                return (
                  <View key={compositeKey} style={isSelected ? styles.selectedRowWrap : undefined}>
                    <MobileBotItemRow
                      item={item}
                      stale={id === 'stale'}
                      snoozed={id === 'snoozed'}
                      unseen={unseen}
                      checked={null}
                      now={now}
                      disabled={false}
                      client={target.client}
                      owner={{
                        name: target.bot.name,
                        avatar: mobileBotAvatarSource(target.bot),
                        ...(showMachineBadges ? { source: target.hostName } : {})
                      }}
                      answers={
                        id === 'needs_you'
                          ? (open) => (
                              <MobileBotTaskInlineAnswers
                                entry={row}
                                onOpen={open}
                                onAnswered={onAnswered}
                                showToast={showToast}
                              />
                            )
                          : undefined
                      }
                      onPress={() => onSelect(row)}
                      onLongPress={() => onLongPress(row)}
                    />
                  </View>
                )
              }}
            />
          )
        }
      )}
    </>
  )
}
