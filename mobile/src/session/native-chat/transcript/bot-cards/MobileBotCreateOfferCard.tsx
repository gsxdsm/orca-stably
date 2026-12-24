// The card a bot shows with `orca bot create --offer`: a new bot it proposes. Nothing is made until
// the owner presses Create bot (or creates from Edit); a line then says so, from the bots there are.
import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { recomputeOn } from '../../../../hooks/recompute-on'
import { Bot } from 'lucide-react-native'
import { isBotMascotId } from '../../../../../../src/shared/bot-avatar'
import { botInitial } from '../../../../../../src/shared/bots/bot-avatar-fallback'
import {
  botCreateOfferAgent,
  botCreateOfferOrigin,
  botCreateOfferView
} from '../../../../../../src/shared/bots/bot-create-offer-view'
import { botTemplateText } from '../../../../../../src/shared/bots/bot-template-text'
import {
  botCreateOfferState,
  proposalCreateParams,
  type BotCreateOfferRecord
} from '../../../../../../src/shared/bots/bot-proposal'
import {
  BOTS_REMOTE_OFFER_ACCEPT_RUNTIME_CAPABILITY,
  BOTS_TEMPLATES_RUNTIME_CAPABILITY
} from '../../../../../../src/shared/bot-runtime-capabilities'
import { isBotAgent } from '../../../../../../src/shared/bot-types'
import { botCreate } from '../../../../bots/core/bot-sheet-operations'
import {
  publishHostBot,
  useHostBotById,
  useHostBotsEntry
} from '../../../../bots/core/host-bot-store'
import type { PhoneBot } from '../../../../bots/core/host-bots-operations'
import { MobileBotAvatar } from '../../../../bots/avatars/MobileBotAvatar'
import { mobileBotAvatarSource } from '../../../../bots/host-bot-row-facts'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import type { RpcClient } from '../../../../transport/rpc/rpc-client-contract'
import { useRouteCapability } from '../../../../worktree/execution-hosts/use-route-capability'
import { mobileNativeChatSessionOptionSay } from '../../input/session-options/native-chat-session-option-copy'
import { mobileBotCreateOfferSay } from './mobile-bot-card-copy'
import { useMobileBotCardHost } from './mobile-bot-card-host'
import { useMobileBotOfferAnswer } from './use-mobile-bot-offer-answer'
import { MobileBotCardFallback } from './MobileBotCardFallback'
import { CHAT_CARD_ICON } from '../kit/mobile-native-chat-card-layout'
import { MobileNativeChatCard, mobileNativeChatSavedForLater } from '../kit/MobileNativeChatCard'
import { useMobileNativeChatDetailsSheet } from '../kit/MobileNativeChatDetailsSheet'
import { NOTIFICATION_MARK } from '../kit/MobileNativeChatNotificationRow'
import { MobileNativeChatSettledLine } from '../kit/MobileNativeChatSettledLine'
import { useNewBotAgentChoices } from '../../../../bots/create/MobileNewBotPickers'
import {
  forgetOfferAgentChoices,
  readOfferAgentChoices
} from '../../../../bots/create/new-bot-host-reads'
import { botAgentLabel } from '../../../../bots/core/mobile-bot-sheet-copy'
import {
  MobileBotCreateOfferDetailsSheet,
  MobileRemoteBotOfferCard
} from './MobileBotOfferRunMetadata'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../src/shared/execution-host/execution-host'
import { errorMessage } from '../../../../../../src/shared/errors/error-message'
import {
  acceptMobileRemoteBotOffer,
  recoverMobileRemoteBotOffer
} from './mobile-bot-remote-offer-operations'
import {
  offerAgentCheck,
  useMobileBotCreateOfferRemote,
  useTakenOver
} from './use-mobile-bot-create-offer-remote'

const NO_BOTS: readonly PhoneBot[] = []

type OfferCardProps = Parameters<typeof MobileInteractiveBotOfferCard>[0]

export function MobileBotCreateOfferCard(props: OfferCardProps): React.JSX.Element {
  const proposer = useHostBotById(props.offer.botId)
  const destination = props.offer.proposal.destination
  const canAcceptRemote = useRouteCapability(BOTS_REMOTE_OFFER_ACCEPT_RUNTIME_CAPABILITY)
  return destination && proposer?.shareViewer === undefined && !canAcceptRemote ? (
    <MobileRemoteBotOfferCard
      proposal={props.offer.proposal}
      destination={destination}
      fontScale={props.fontScale}
    />
  ) : (
    <MobileInteractiveBotOfferCard {...props} />
  )
}

function MobileInteractiveBotOfferCard({
  offer,
  cardId,
  fallback,
  fontScale
}: {
  offer: BotCreateOfferRecord
  cardId: string
  fallback: string
  fontScale: number
}): React.JSX.Element {
  const t = useMobileTranslation()
  const queryClient = useQueryClient()
  const say = mobileBotCreateOfferSay(t)
  const host = useMobileBotCardHost()
  const client = host?.client ?? null
  const proposer = useHostBotById(offer.botId)
  const teammate = proposer?.shareViewer !== undefined
  const destination = !teammate ? offer.proposal.destination : undefined
  const resolvedDestination =
    destination && host?.resolveRemoteDestination
      ? host.resolveRemoteDestination(destination.installationId)
      : null
  const targetHostKey = destination
    ? (resolvedDestination?.hostKey ?? null)
    : (host?.hostKey ?? null)
  const targetClient = destination ? (resolvedDestination?.client ?? null) : client
  const targetLabel = destination
    ? (resolvedDestination?.label ?? destination.label)
    : (host?.hostLabel ?? '')
  const bots = useHostBotsEntry(targetHostKey)?.bots ?? NO_BOTS
  const takesTemplates = useRouteCapability(BOTS_TEMPLATES_RUNTIME_CAPABILITY)
  const sheet = useMobileNativeChatDetailsSheet()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const answer = useMobileBotOfferAnswer(offer.botId, cardId)
  const remote = useMobileBotCreateOfferRemote({
    destination,
    client,
    hostKey: host?.hostKey ?? null,
    botId: offer.botId,
    offerId: offer.offerId
  })
  const state = !proposer
    ? null
    : destination
      ? remote.result
        ? remote.result.state === 'deleted'
          ? ({ kind: 'deleted' } as const)
          : ({ kind: 'created', botId: remote.result.botId } as const)
        : botCreateOfferState(offer, {}, bots)
      : botCreateOfferState(offer, proposer, teammate ? [] : bots)
  const created =
    !teammate && state?.kind === 'created' ? bots.find((bot) => bot.id === state.botId) : undefined
  const taken = useTakenOver(
    destination ? null : client,
    created?.folderWorkspaceId,
    destination ? undefined : offer.proposal.worktrees
  )
  // Only an open card that asks for an agent (or targets a remote computer) asks whether it can run it.
  const asked =
    offer.proposal.agent ??
    (destination && proposer && isBotAgent(proposer.agent) ? proposer.agent : undefined)
  // Tapping a card that can't run its agent asks again (an agent installed, a computer back since).
  const [askedAgain, setAskedAgain] = useState(0)
  const read = useMemo(
    () => recomputeOn([askedAgain], () => (from: RpcClient) => readOfferAgentChoices(from)),
    [askedAgain]
  )
  const choices = useNewBotAgentChoices(
    !teammate && asked && !remote.pending && (state?.kind === 'open' || state?.kind === 'nameTaken')
      ? targetClient
      : null,
    read
  )
  if (!proposer || !state || !host) {
    return (
      <MobileBotCardFallback
        icon={Bot}
        title={t('chat.botCards.offer.fallbackTitle', 'New bot offer')}
        meta={t('chat.botCards.finishOnComputer', 'Finish it in Orca on your computer')}
        fallback={fallback}
        fontScale={fontScale}
      />
    )
  }
  const { proposal } = offer
  const view = botCreateOfferView(offer, state, created, taken, say, (text) =>
    botTemplateText(text, t)
  )
  const fromOffer = { botId: proposer.id, offerId: offer.offerId }
  const blockedHint =
    destination && !targetClient
      ? t('bots.new.hostUnreachable', 'Can’t reach {{host}}', { host: targetLabel })
      : null
  // The agent the card asks for, never swapped for another, else its proposer's. A proposer's agent
  // this build doesn't know isn't made directly; Edit picks one.
  const runs =
    view.open || (view.createdBotId && asked)
      ? botCreateOfferAgent(
          proposal,
          proposer,
          view.open && !teammate && !blockedHint
            ? offerAgentCheck(asked, choices, t, targetLabel)
            : { kind: 'ready' },
          botAgentLabel,
          say,
          created,
          mobileNativeChatSessionOptionSay(t)
        )
      : null
  const agent = runs?.create === 'ready' ? runs.agent : null
  const edit = () =>
    host.editOffer({
      proposal,
      ...(runs ? { agent: runs.agent } : {}),
      ...(asked ? { askedBy: proposer.name } : {}),
      fromOffer,
      origin: botCreateOfferOrigin(proposal, proposer.name, say, (text) =>
        botTemplateText(text, t)
      ),
      templatePackages: takesTemplates,
      ...(destination && resolvedDestination
        ? {
            remoteDestination: {
              installationId: destination.installationId,
              destination: resolvedDestination,
              onAccepted: remote.save
            }
          }
        : {})
    })
  const fail = (caught: unknown) => setError(errorMessage(caught))

  const create = () => {
    if (!client || !agent) {
      return
    }
    if (destination) {
      if (!targetClient) {
        return
      }
      setBusy(true)
      setError(null)
      void acceptMobileRemoteBotOffer(
        client,
        targetClient,
        destination.installationId,
        fromOffer,
        proposalCreateParams({ ...proposal, worktrees: undefined }, agent, {
          templatePackages: takesTemplates
        })
      )
        .then(remote.save)
        .catch((caught: unknown) => {
          remote.refresh()
          fail(caught)
        })
        .finally(() => setBusy(false))
      return
    }
    setBusy(true)
    setError(null)
    // The host makes one bot per card, however many devices press.
    void botCreate
      .request(
        client,
        proposalCreateParams(proposal, agent, { templatePackages: takesTemplates, fromOffer })
      )
      .then((response) =>
        publishHostBot(host.hostKey, botCreate.interpret(response).bot, queryClient)
      )
      .catch(fail)
      .finally(() => setBusy(false))
  }

  const recover = () => {
    if (!client) {
      return
    }
    if (remote.pending && remote.state && targetClient) {
      setBusy(true)
      setError(null)
      void recoverMobileRemoteBotOffer(client, targetClient, remote.state)
        .then(remote.save)
        .catch(fail)
        .finally(() => setBusy(false))
      return
    }
    setError(null)
    remote.refresh()
  }

  const showCheckCreation =
    !teammate &&
    Boolean(destination) &&
    (remote.pending || (remote.failed && remote.state === undefined && !blockedHint))
  const isRemoteHost = host.executionHost && host.executionHost !== LOCAL_EXECUTION_HOST_ID
  const shownError = error ?? answer.error
  const warning =
    blockedHint ??
    runs?.warning ??
    (!teammate && view.open && view.open.actions !== 'rename' && !runs
      ? t(
          'chat.botCards.offer.unknownAgent',
          '{{bot}} runs an agent this app doesn’t know. Edit to pick one.',
          { bot: proposer.name }
        )
      : null)
  const testID = `bot-create-offer-card:${cardId}`
  const face = (size: number) => (
    <MobileBotAvatar
      avatar={
        proposal.mascot && isBotMascotId(proposal.mascot)
          ? { kind: 'mascot', id: proposal.mascot }
          : { kind: 'text', text: botInitial(proposal.name) }
      }
      size={size}
    />
  )
  const more = () => {
    sheet.show()
    if (runs?.create === 'unavailable') {
      if (targetClient && choices?.unavailable?.[runs.agent] === 'check-failed') {
        forgetOfferAgentChoices(targetClient, choices)
      }
      setAskedAgain(askedAgain + 1)
    }
  }
  const openCreated = () => {
    if (!created) {
      return
    }
    void (destination && resolvedDestination
      ? resolvedDestination.openBotHome(created)
      : host.openBotHome(created))
  }
  const settled = created ? (
    <MobileNativeChatSettledLine
      icon={<MobileBotAvatar avatar={mobileBotAvatarSource(created)} size={NOTIFICATION_MARK} />}
      label={t('chat.botCards.offer.createdCapsule', 'Created {{name}}', { name: view.title })}
      detail={view.takeover}
      onPress={openCreated}
      // A chat can hold several created cards; each says which bot it opens.
      accessibilityLabel={[say('openBot', { name: view.title }), view.takeover]
        .filter(Boolean)
        .join(', ')}
      fontScale={fontScale}
      testID={testID}
    />
  ) : !view.open ? (
    <MobileNativeChatSettledLine
      declined
      label={view.title}
      detail={view.line.text}
      fontScale={fontScale}
      testID={testID}
    />
  ) : null
  const rename = view.open?.actions === 'rename'
  const editDisabled = Boolean(destination && !targetClient)
  const createDisabled = busy || !agent || editDisabled
  return (
    <>
      <MobileNativeChatCard
        icon={face(CHAT_CARD_ICON)}
        title={view.title}
        text={rename ? view.open?.note : view.line.text}
        problem={
          shownError
            ? { tone: 'red', text: shownError, keepText: true }
            : warning
              ? { tone: 'amber', text: warning, keepText: true }
              : null
        }
        later={{
          label: mobileNativeChatSavedForLater(t, view.title),
          icon: face(NOTIFICATION_MARK),
          disabled: busy,
          // A teammate can't make it, so Not now is their one answer.
          ...(teammate ? { closed: answer.dismissed, onClose: answer.dismiss } : {})
        }}
        onOpen={more}
        onOpenHint={t('common.details', 'Details')}
        actions={
          teammate
            ? []
            : showCheckCreation
              ? [
                  {
                    label: t('chat.botCards.offer.recover', 'Check creation'),
                    pending: busy,
                    disabled: busy || Boolean(blockedHint),
                    onPress: recover
                  }
                ]
              : rename
                ? [{ label: say('rename'), disabled: editDisabled, onPress: edit }]
                : [
                    agent || !warning
                      ? {
                          label: say('create'),
                          pending: busy,
                          disabled: createDisabled,
                          onPress: create
                        }
                      : { label: say('edit'), disabled: editDisabled, onPress: edit }
                  ]
        }
        settled={settled}
        fontScale={fontScale}
        testID={testID}
      />
      <MobileBotCreateOfferDetailsSheet
        sheet={sheet}
        title={view.title}
        subtitle={rename ? view.line.text : (view.open?.note ?? undefined)}
        proposal={proposal}
        host={destination ? targetLabel : isRemoteHost ? host.hostLabel : undefined}
        runs={runs}
        teammate={teammate}
        editDisabled={editDisabled}
        onEdit={edit}
        say={say}
      />
    </>
  )
}
