import type { ToastContent } from '../../components/feedback/toast-content'
import { HostStatusGatesContext } from '../../components/host-connection/host-protocol-gates-context'
import { useHostStatusGates } from '../../transport/connection/host-status-gates'
import { ItemAskAnswers, useNeedsYouAnswer } from '../items/MobileBotNeedsYouAnswers'
import type { BotTaskRowEntry } from './bot-tasks-filter'

/**
 * Renders inline Needs-you answer chips under a multi-machine Bot Tasks row,
 * providing the target host's protocol gates so capability checks work across paired servers.
 */
export function MobileBotTaskInlineAnswers({
  entry,
  onOpen,
  onAnswered,
  showToast
}: {
  entry: BotTaskRowEntry
  onOpen: () => void
  onAnswered: () => void
  showToast: (toast: string | ToastContent) => void
}): React.JSX.Element {
  const { target, item, compositeKey } = entry
  const gates = useHostStatusGates({
    hostId: target.pairedHostId,
    client: target.client,
    connState: target.online ? 'connected' : 'disconnected'
  })
  const answerFor = useNeedsYouAnswer(showToast)
  const answer = answerFor(`tasks:${compositeKey}`)

  return (
    <HostStatusGatesContext.Provider value={gates}>
      <ItemAskAnswers
        item={item}
        hostName={target.hostName}
        client={target.client}
        disabled={!target.online || target.client === null}
        answer={(toast, send, options) => {
          answer(
            toast,
            async () => {
              const failure = await send()
              if (failure === null) {
                onAnswered()
              }
              return failure
            },
            options
          )
        }}
        onOpen={onOpen}
      />
    </HostStatusGatesContext.Provider>
  )
}
