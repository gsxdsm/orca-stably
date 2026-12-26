// Remote-destination reservation state, agent availability check, and takeover count for mobile bot-create offer cards.
import { useEffect, useMemo, useState } from 'react'
import type { BotAgent } from '../../../../../../src/shared/bot-types'
import {
  botCreateOfferTakenOver,
  type BotOfferAgentCheck
} from '../../../../../../src/shared/bots/create/bot-create-offer-view'
import type {
  BotCreateOfferRecord,
  BotOfferDestination
} from '../../../../../../src/shared/bots/create/bot-proposal'
import type { BotOfferSourceState } from '../../../../../../src/shared/rpc-contract/bot-remote-offer-params'
import { workspaceLineageRead } from '../../../../bots/core/host-bots-operations'
import { useNewBotAgentChoices } from '../../../../bots/create/MobileNewBotPickers'
import {
  forgetOfferAgentChoices,
  readOfferAgentChoices,
  type NewBotAgentChoices
} from '../../../../bots/create/new-bot-host-reads'
import { recomputeOn } from '../../../../hooks/recompute-on'
import type { Translate } from '../../../../i18n/mobile-i18n'
import type { RpcClient } from '../../../../transport/rpc/rpc-client-contract'
import {
  botOfferReservationRead,
  isMobileRemoteOfferMethodUnavailable
} from './mobile-bot-remote-offer-operations'

/** Whether `host` can run the agent a card asks for, from its New bot answer; a failed read is
 *  never able, and the host's own reason is said in the phone's words. */
export function offerAgentCheck(
  asked: BotAgent | undefined,
  choices: NewBotAgentChoices | null,
  t: Translate,
  computer: string
): BotOfferAgentCheck {
  if (!asked) {
    return { kind: 'ready' }
  }
  if (!choices) {
    return { kind: 'checking' }
  }
  const said = choices.unavailable?.[asked]
  if (!choices.failed && choices.agents.includes(asked) && said === undefined) {
    return { kind: 'ready' }
  }
  const reason =
    choices.failed || said === 'check-failed'
      ? t('chat.botCards.offer.checkFailed', 'Couldn’t check {{computer}}', { computer })
      : said === 'off'
        ? t('chat.botCards.offer.agentOff', 'Off in Agent settings on {{computer}}', { computer })
        : said === undefined || said === 'not-installed' || said === 'not-on-host'
          ? t('chat.botCards.offer.notOnComputer', 'Not on {{computer}}', { computer })
          : t('chat.botCards.offer.cantRunOn', 'Can’t run on {{computer}}', { computer })
  return { kind: 'unavailable', reason }
}

/** Reads whether `targetClient` can run `asked`, preserving a known-ready answer across rechecks. */
export function useOfferAgentChoices(args: {
  asked: BotAgent | undefined
  enabled: boolean
  targetClient: RpcClient | null
}): {
  choices: NewBotAgentChoices | null
  recheck: (agent: BotAgent, keepReady: boolean) => void
} {
  const { asked, enabled, targetClient } = args
  // Tapping a card asks again (its agent installed, removed or turned off, a computer back since).
  // `ready` is the answer it could run on: a read that can't tell takes nothing back.
  const [{ askedAgain, ready }, setRecheck] = useState<{
    askedAgain: number
    ready: { client: RpcClient; choices: NewBotAgentChoices } | null
  }>({ askedAgain: 0, ready: null })
  const read = useMemo(
    () =>
      recomputeOn([askedAgain], () => async (from: RpcClient) => {
        const readyHere = ready?.client === from ? ready.choices : null
        const next = await readOfferAgentChoices(from, readyHere !== null)
        const couldNotTell = next.failed || (asked && next.unavailable?.[asked] === 'check-failed')
        return couldNotTell && readyHere ? readyHere : next
      }),
    [asked, askedAgain, ready]
  )
  const choices = useNewBotAgentChoices(enabled ? targetClient : null, read)
  return {
    choices,
    recheck: (agent, keepReady) => {
      if (!targetClient || !choices) {
        return
      }
      if (choices.unavailable?.[agent] === 'check-failed') {
        forgetOfferAgentChoices(targetClient, choices)
      }
      setRecheck({
        askedAgain: askedAgain + 1,
        ready: keepReady ? { client: targetClient, choices } : null
      })
    }
  }
}

/** How many of the asked-for workspaces are under the new bot now; read once it exists. */
export function useTakenOver(
  client: RpcClient | null,
  createdFolderId: string | undefined,
  worktrees: BotCreateOfferRecord['proposal']['worktrees']
): number {
  const [taken, setTaken] = useState(0)
  useEffect(() => {
    if (!client || !createdFolderId || !worktrees?.length) {
      return
    }
    let live = true
    void workspaceLineageRead
      .request(client)
      .then((response) => {
        const reply = workspaceLineageRead.interpret(response)
        if (live && reply.accepted) {
          const lineage = reply.value.workspaceLineage
          setTaken(
            botCreateOfferTakenOver(
              { folderWorkspaceId: createdFolderId },
              worktrees,
              (child) => lineage[child]?.parentWorkspaceKey
            )
          )
        }
      })
      // Unread, the card says it asked; it never claims a take-over it can't see.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [client, createdFolderId, worktrees])
  return taken
}

export type MobileBotCreateOfferRemoteState = {
  state: BotOfferSourceState | null | undefined
  failed: boolean
  pending: boolean
  result: BotOfferSourceState['result']
  save: (next: BotOfferSourceState | null) => void
  refresh: () => void
}

export function useMobileBotCreateOfferRemote(args: {
  destination: BotOfferDestination | undefined
  client: RpcClient | null
  hostKey: string | null
  botId: string
  offerId: string
}): MobileBotCreateOfferRemoteState {
  const { destination, client, hostKey, botId, offerId } = args
  const [revision, setRevision] = useState(0)
  const key = destination ? JSON.stringify([hostKey, botId, offerId, revision]) : null
  const [answer, setAnswer] = useState<{
    key: string
    value?: BotOfferSourceState | null
    failed?: true
  } | null>(null)

  useEffect(() => {
    if (!destination || !client || !key) {
      return
    }
    let live = true
    void botOfferReservationRead
      .request(client, { botId, offerId })
      .then((response) => {
        if (live) {
          setAnswer({ key, value: botOfferReservationRead.interpret(response) })
        }
      })
      .catch((caught: unknown) => {
        if (!live) {
          return
        }
        // A host whose mobile allowlist predates remote offers hasn't reserved from mobile; keep the card open.
        if (isMobileRemoteOfferMethodUnavailable(caught)) {
          setAnswer({ key, value: null })
        } else {
          setAnswer({ key, failed: true })
        }
      })
    return () => {
      live = false
    }
  }, [client, destination, botId, offerId, key])

  const state = key && answer?.key === key ? answer.value : undefined
  const failed = Boolean(key && answer?.key === key && answer.failed)
  return {
    state,
    failed,
    pending: Boolean(state && !state.result),
    result: state?.result,
    save: (next) => {
      if (key) {
        setAnswer({ key, value: next })
      }
    },
    refresh: () => setRevision((previous) => previous + 1)
  }
}
