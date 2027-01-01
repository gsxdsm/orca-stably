import type { BotItem } from '../../../src/shared/bots/items/bot-items'
import type { BotChatTreeWorker } from '../../../src/shared/bots/chat-tree/bot-chat-tree'
import { botHomeWorktreeId } from '../bots/core/host-bots-read'
import { openBotItemFile } from '../bots/items/bot-item-file-open'
import { MobileBotItemPage } from '../bots/items/MobileBotItemPage'
import type { BotItemSheet } from '../bots/items/MobileBotItemSheets'
import type { PhoneBotItemStepper } from '../bots/items/use-phone-bot-item-walk'
import type { ToastContent } from '../components/feedback/toast-content'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useRouteHandoff } from '../navigation/route-handoff'
import { TargetHostGatesProvider } from './RailBotItemTargetHost'
import type { RailBotTarget } from './rail-bot-targets'

/** The rail sheet's open item, still on the host it was opened from after its list page moves. */
export function RailBotItemPage({
  shown,
  target,
  reads,
  showToast,
  onBack,
  setSheet,
  onOpenChat,
  onOpenWorker,
  onClose,
  onCommentBoxHeight,
  rowOf,
  isNew,
  current
}: {
  shown: { uid: string; stepper: PhoneBotItemStepper | null }
  target: RailBotTarget
  reads: number
  showToast: (toast: string | ToastContent) => void
  onBack: () => void
  setSheet: (sheet: BotItemSheet) => void
  onOpenChat: (item: BotItem) => void
  onOpenWorker: (worker: BotChatTreeWorker) => void
  onClose: () => void
  onCommentBoxHeight: (height: number) => void
  rowOf: (uid: string) => BotItem | null
  isNew: (item: BotItem) => boolean
  current: () => boolean
}): React.JSX.Element {
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  return (
    <TargetHostGatesProvider target={target}>
      <MobileBotItemPage
        key={shown.uid}
        {...shown}
        client={target.client}
        hostKey={target.hostKey}
        hostId={target.pairedHostId}
        executionHost={target.executionHost}
        bot={target.bot}
        showToast={showToast}
        reads={reads}
        online={target.online}
        hostName={target.hostName}
        onBack={onBack}
        setSheet={setSheet}
        onOpenChat={onOpenChat}
        onOpenWorker={onOpenWorker}
        onOpenFile={(path) =>
          openBotItemFile({
            path,
            router,
            client: target.client,
            hostId: target.pairedHostId,
            executionHost: target.executionHost,
            worktreeId: botHomeWorktreeId(target.bot),
            t,
            toast: showToast,
            onRequestClose: onClose,
            current
          })
        }
        onCommentBoxHeight={onCommentBoxHeight}
        rowOf={rowOf}
        isNew={isNew}
      />
    </TargetHostGatesProvider>
  )
}
