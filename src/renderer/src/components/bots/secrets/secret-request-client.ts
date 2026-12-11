// A secret request's live state, read from the bot's host (which asks orca-secretd), again on the
// host's bots-changed notice and every few seconds while it waits, so the card settles everywhere.
import { useCallback, useEffect, useState } from 'react'
import { callBotRpc, type BotOnHost, type BotRef } from '@/lib/bot-hosts'
import { onBotsChanged } from '@/lib/bots-changed-window-event'
import type {
  SecretChoice,
  SecretRequestView
} from '../../../../../shared/secrets/secret-broker-protocol'

const PENDING_REREAD_MS = 5_000

export type SecretRequestRead =
  | { state: 'loading' }
  | { state: 'gone'; error: string | null }
  | { state: 'ready'; view: SecretRequestView }

export function useSecretRequest(
  bot: BotRef,
  requestId: string
): { read: SecretRequestRead; reread: () => void } {
  const [read, setRead] = useState<SecretRequestRead>({ state: 'loading' })
  const reread = useCallback(() => {
    callBotRpc<SecretRequestView[]>(bot, 'bots.secrets.view', { requestIds: [requestId] }).then(
      ([view]) => setRead(view ? { state: 'ready', view } : { state: 'gone', error: null }),
      (error: unknown) =>
        setRead({ state: 'gone', error: error instanceof Error ? error.message : null })
    )
  }, [bot, requestId])
  useEffect(() => {
    reread()
    return onBotsChanged(() => reread(), bot.hostId)
  }, [bot.hostId, reread])
  const pending = read.state === 'ready' && read.view.status === 'pending'
  useEffect(() => {
    if (!pending) {
      return
    }
    // Expiry happens in the broker; a quiet re-read catches it if no notice arrives.
    const timer = setTimeout(reread, PENDING_REREAD_MS)
    return () => clearTimeout(timer)
  }, [pending, read, reread])
  return { read, reread }
}

export function answerSecretRequest(
  bot: BotOnHost,
  requestId: string,
  choice: SecretChoice,
  options: { grantMinutes?: number; pauseMinutes?: number } = {}
): Promise<SecretRequestView> {
  return callBotRpc<SecretRequestView>(bot, 'bots.secrets.decide', {
    requestId,
    choice,
    ...(options.grantMinutes ? { grantMinutes: options.grantMinutes } : {}),
    ...(options.pauseMinutes ? { pauseMinutes: options.pauseMinutes } : {})
  })
}

export function revokeSecretGrant(bot: BotOnHost, grantId: string): Promise<unknown> {
  return callBotRpc(bot, 'bots.secrets.revoke', { grantId })
}

export function unpauseSecretAsks(bot: BotOnHost, botId: string): Promise<unknown> {
  return callBotRpc(bot, 'bots.secrets.unpause', { botId })
}
