import { useMemo, useRef } from 'react'
import type { PhoneAsk } from '../bots/items/phone-needs-you-asks'
import { createWorkerApprovalScope } from '../bots/items/worker-approval-stream-store'
import type { RailBotTarget } from './rail-bot-targets'

/** Tracks multi-host worker-approval streams and remembers each coordinator's owning target across held answers. */
export function useRailWorkerApprovals({
  targets,
  shownTargets,
  asks,
  online,
  failed,
  targetFailed
}: {
  targets: readonly RailBotTarget[]
  shownTargets: readonly RailBotTarget[]
  asks: readonly { ask: PhoneAsk; target: RailBotTarget }[]
  online: boolean
  failed: boolean
  targetFailed: (target: RailBotTarget) => boolean
}) {
  const targetKeyByCoordinator = useRef(new Map<string, string>())
  const defaultClient = shownTargets[0]?.client ?? null
  const scope = useMemo(() => createWorkerApprovalScope(defaultClient), [defaultClient])

  for (const { ask, target } of asks) {
    if (ask.open && 'worker' in ask.open && ask.open.worker.dispatchId) {
      targetKeyByCoordinator.current.set(ask.open.coordinator, target.key)
    }
  }

  const targetOf = (sessionId: string): RailBotTarget | undefined => {
    const key = targetKeyByCoordinator.current.get(sessionId)
    return (key ? targets.find((target) => target.key === key) : undefined) ?? shownTargets[0]
  }

  return {
    scope,
    disabled: !online || shownTargets.every(targetFailed),
    clientOf: (sessionId: string) => targetOf(sessionId)?.client ?? null,
    disabledOf: (sessionId: string) => {
      const target = targetOf(sessionId)
      return target ? target.client === null || targetFailed(target) : !online || failed
    }
  }
}
