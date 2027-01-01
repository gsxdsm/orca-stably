/* eslint-disable max-lines -- Why: the fork's additions sit beside upstream's in this owner after the upstream merge. */
import { isBotGroupMemberSession } from '#shared/bots/groups/bot-group'
import { useMobileBotUpdateList } from './transcript/projection/use-mobile-bot-update-list'
import { MobileBotFirstScreen, useMobileBotFirstScreen } from './MobileBotFirstScreen'
import { useMobileBotQuestionAnswering } from './transcript/bot-questions/use-mobile-bot-question-answering'
import { MobileBotCardContexts } from './transcript/bot-cards/MobileBotCardContexts'
import type { MobileNativeChatViewProps } from './mobile-native-chat-view-props'
import { useMobileNativeChatItemNavigation } from './transcript/viewport/use-mobile-native-chat-item-navigation'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { useCallback, useContext, useMemo } from 'react'
import { MobileNativeChatBotIdentityContext } from './mobile-native-chat-bot-identity'
import { MobileBotPausedContext } from './use-mobile-paused-bot'
import { nativeChatTaskListPredecessors } from '#shared/native-chat/input/task-lists/native-chat-task-list-history'
import {
  MobileNativeChatDisclosureContext,
  useMobileNativeChatDisclosures
} from './transcript/viewport/mobile-native-chat-disclosure-store'
import { MobileNativeChatOpenSubagentProvider } from './input/mobile-native-chat-open-subagent'
import { View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { MobileNativeChatReadMark } from './status/MobileNativeChatReadMark'
import { MobileNativeChatComposerNotices } from './status/MobileNativeChatComposerNotices'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { stylesSheet } from './mobile-native-chat-view-styles'
import { MobileNativeChatRidingColumn } from './composer/menus/MobileNativeChatRidingColumn'
import * as Install from './install/MobileNativeChatInstall'
import { MobileNativeChatEmptyStateView } from './transcript/viewport/MobileNativeChatEmptyStateView'
import { mobileNativeChatListFooter } from './transcript/viewport/mobile-native-chat-list-footer'
import { mobileNativeChatListHeader } from './transcript/viewport/mobile-native-chat-list-header'
import { mobileNativeChatEmptyState } from './transcript/projection/mobile-native-chat-render-data'
import { useMobileNativeChatTransientData } from './transcript/projection/use-mobile-native-chat-transient-data'
import { useMobileNativeChatRowKeys } from './transcript/projection/mobile-native-chat-row-keys'
import { useMobileNativeChatPinchGesture } from './transcript/viewport/mobile-native-chat-pinch-zoom'
import { useNativeChatTextSettings } from './preferences/native-chat-text-settings'
import { useMobileNativeChatTailFollow } from './transcript/viewport/use-mobile-native-chat-tail-follow'
import { useMobileNativeChatTurnDisclosure } from './transcript/turn-state/use-mobile-native-chat-turn-disclosure'
import { mobileNativeChatComposerPlaceholder } from './composer/field/use-mobile-native-chat-input-lease'
import { GLASS_ON } from '../../components/glass/glass-surface'
import { MobileEdgeFade } from '../../components/list/MobileEdgeFade'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { MobileNativeChatDraftComposer } from './composer/MobileNativeChatDraftComposer'
import { MobileNativeChatComposerSlot } from './composer/MobileNativeChatComposerSlot'
import { MobileNativeChatPromptCard } from './input/prompts/MobileNativeChatPromptCard'
import {
  MobileWorkerApprovalReceiptsContext,
  useMobileWorkerApprovalReceiptPlacement
} from './transcript/messages/MobileNativeChatWorkerApprovalReceipts'
import type { MobileNativeChatMicProps } from './composer/dictation/MobileNativeChatComposerMic'
import {
  NO_COMPOSER_TRAY,
  type ComposerTrayProps
} from './composer/menus/use-mobile-native-chat-composer-tray'
import { MobileNativeChatScrollRootsBoundary } from './transcript/viewport/MobileNativeChatScrollRootsBoundary'
import { useMobileNativeChatPreviousStops } from './transcript/use-mobile-native-chat-previous-stops'
import { MobileNativeChatActivityBar } from './input/MobileNativeChatActivityBar'
import { useMobileNativeChatSubagentTranscript } from './input/use-mobile-native-chat-subagent-transcript'
import { useMobileNativeChatUnderfill } from './transcript/ingestion/use-mobile-native-chat-underfill'
import { useChatBottomFit } from './composer/use-chat-bottom-fit'
import { DuoRailComposerTop, MobileNativeChatJumpControls } from '../duo-rail-jump-controls'
import { MobileNativeChatRowList } from './transcript/MobileNativeChatRowList'
import { useMobileNativeChatRowRenderer } from './transcript/projection/use-mobile-native-chat-row-renderer'
import { MobileNativeChatDeliveryContext } from './transcript/notices/mobile-native-chat-delivery'
import { useMobileNativeChatRefusedSends } from './transcript/notices/use-mobile-native-chat-refused-sends'
import { MobileNativeChatOpenFileContext } from './links/mobile-native-chat-open-file-context'
import { MobileNativeChatChangedFilesCardContext } from './transcript/tool-results/mobile-native-chat-changed-files-card-context'
import { MobileNativeChatDockMotion } from './lower-region/MobileNativeChatDockMotion'
import { MobileNativeChatLowerRegion } from './lower-region/MobileNativeChatLowerRegion'
import { MobileNativeChatQueueAbovePromptContext } from './lower-region/mobile-native-chat-lower-region-context'
import { MobileNativeChatPromptStrip } from './input/prompts/MobileNativeChatPromptStrip'
import { useMobileNativeChatPromptSlot } from './input/prompts/use-mobile-native-chat-prompt-slot'
import { MobileNativeChatOfflineQueue } from './input/queued-messages/MobileNativeChatOfflineQueue'
import { useMobileNativeChatOfflineQueue } from './composer/delivery/use-mobile-native-chat-offline-sends'
import { useMobileNativeChatUnderlay } from './lower-region/mobile-native-chat-underlay'
import { useThemedStyles } from '../../theme/themed-styles'
import { LoadedContent } from '../../components/motion/LoadedContent'
import { useSystemTextScale } from '../../theme/use-system-text-scale'

export type { MobileNativeChatInputLockReason } from './mobile-native-chat-view-props'

type Props = ComposerTrayProps & MobileNativeChatMicProps & MobileNativeChatViewProps

export function MobileNativeChatView({
  itemNavigation,
  messages,
  folded,
  taskList = null,
  subagentSeed = null,
  readSubagentPage = null,
  initialSubagentId = null,
  status,
  error,
  readFailedFinally = false,
  onRetryRead,
  clearing = false,
  agent,
  sessionLive,
  agentWorking,
  canStop = agentWorking,
  sendFollowUp,
  awaitingInput = null,
  structuredActivityUi = false,
  turnIndicator = null,
  workingStartedAt,
  settledTurns,
  turnJournal = null,
  showsTurnDiffs = true,
  transcriptLoading = false,
  attentionRead = null,
  receipts = null,
  actionablePromptIds,
  onStop,
  streaming,
  hasMore,
  olderPages = 'idle',
  onLoadEarlier,
  onSend,
  sendSurfaceId,
  sessionId = null,
  pickedTargetSelection,
  getSendCompletionGeneration,
  getComposerEditGeneration,
  pending,
  onWithdrawPending,
  imagePreviewsByMessageId,
  draftKey,
  composerScopeKey,
  onComposerTextChange,
  onAttachImage,
  onPasteImages,
  attachments,
  onRemoveAttachment,
  isAttaching,
  onMicPress,
  micActive,
  micStarting,
  micProcessing,
  dictationMode,
  onMicPressIn,
  onMicPressOut,
  inputLockReason,
  hostOutage = null,
  agentInstall = null,
  startFailure = null,
  sendErrorMessage,
  onClearSendError,
  onDismissSendError,
  filePaths,
  onNeedFiles,
  fileReference,
  skillDiscovery,
  onNeedSkills,
  sessionOptions,
  contextUsage = null,
  promptSuggestion = null,
  structuredComposer: structured = null,
  ask,
  askKey,
  askWait,
  onDismissAsk,
  onAnswerAsk,
  askPending,
  askSendSource,
  askRequiresTerminal = false,
  onAnswerInTerminal,
  onCancelAsk,
  onCancelPrompt,
  onCollapseAsk,
  onCollapsePrompt,
  collapsedPrompt,
  question,
  onAnswerQuestion,
  questionAttachTo,
  permission,
  workerDock,
  workerApprovals,
  promptKey,
  onRespondPermission,
  composerTray: {
    content: trayContent,
    queueKey,
    composerInputRef: inputRef,
    ...tray
  } = NO_COMPOSER_TRAY,
  onOpenFile,
  keyboardInset = 0
}: Props): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const underlay = useMobileNativeChatUnderlay()
  const t = useMobileTranslation()
  const { bottomInset, composerFit, transcriptInset } = useChatBottomFit(keyboardInset)
  const { fontScale, pinchGesture } = useMobileNativeChatPinchGesture()
  const subagent = useMobileNativeChatSubagentTranscript({
    messages,
    folded,
    streaming,
    pending,
    agent,
    sendSurfaceId,
    taskList,
    subagentSeed,
    readSubagentPage,
    initialSubagentId
  })
  const historyHasMore = subagent.childHistory?.hasMore ?? hasMore
  const historyOlderPages = subagent.childHistory?.olderPages ?? olderPages
  const onHistoryLoadEarlier = subagent.childHistory?.loadEarlier ?? onLoadEarlier
  const { font, lineSpacing } = useNativeChatTextSettings()

  const transcriptScopeKey = subagent.focusedId
    ? `${sendSurfaceId}\0${subagent.focusedId}`
    : sendSurfaceId
  const data = useMobileNativeChatTransientData(
    {
      folded: subagent.shownFolded,
      streaming: subagent.shownStreaming,
      pending: subagent.shownPending,
      imagePreviewsByMessageId: subagent.focusedId ? undefined : imagePreviewsByMessageId
    },
    transcriptScopeKey
  )
  // A focused subagent is a different transcript, so tail-follow restarts with it.
  const tail = useMobileNativeChatTailFollow({
    hasItems: data.length > 0,
    scopeKey: transcriptScopeKey,
    turnLive: subagent.focusedId ? false : agentWorking === true,
    turnJournal
  })
  const { jumpToTail, sendWithPin, recordScrollMetrics } = tail
  const { scrollMayLoadEarlier, jumpToPreviousMessage, onStructuredSendSettled } = tail

  const hasAttachments = Boolean(attachments?.length || structured?.files.length || isAttaching)
  const {
    promptCardKey,
    collapsed,
    chatHasPrompt,
    promptShown,
    promptCardState,
    promptDeferred,
    promptOwnsInput,
    workerApproval,
    notice,
    banner
  } = useMobileNativeChatPromptSlot(
    { sendSurfaceId, composerScopeKey, draftKey, hasAttachments, micActive, micProcessing },
    { ask, askKey, askRequiresTerminal, permission, promptKey, question, collapsedPrompt },
    { workerApprovals, sendErrorMessage, onDismissSendError },
    inputRef
  )
  const waitingOnYou = chatHasPrompt || awaitingInput != null
  // Lock only terminal-backed Send (shown or deferred): it can answer an agent prompt, while drafting is harmless and structured sends queue.
  const hasPrompt = promptShown || promptDeferred
  const member = isBotGroupMemberSession(sessionId)
  const sendStructured = useCallback<typeof onSend>(
    async (text, intent) => {
      let clientMessageId: string | undefined
      try {
        return await onSend(text, {
          ...intent,
          onCreated: (id) => {
            clientMessageId = id
            intent?.onCreated?.(id)
          }
        })
      } finally {
        if (clientMessageId) {
          onStructuredSendSettled(clientMessageId)
        }
      }
    },
    [onSend, onStructuredSendSettled]
  )
  const sendToHost = structuredActivityUi ? sendStructured : onSend
  const offlineQueue = useMobileNativeChatOfflineQueue({
    scope: draftKey,
    inputLockReason: inputLockReason ?? null,
    held: member || (structuredActivityUi ? status !== 'ready' : waitingOnYou),
    send: sendToHost,
    readTargetSelection: useCallback(() => pickedTargetSelection, [pickedTargetSelection])
  })
  // Typed card fallbacks still need the host's refusal. Never add them to a member's queue.
  const sendMessage = member ? sendToHost : offlineQueue.send
  const handleSend = useCallback(
    async (...send: Parameters<typeof onSend>): Promise<boolean> => {
      // Retire the previous notice before this action can report a new one.
      onClearSendError?.()
      return sendWithPin(() => sendMessage(...send))
    },
    [sendMessage, onClearSendError, sendWithPin]
  )

  const delivery = useMobileNativeChatRefusedSends({
    pending,
    send: waitingOnYou || offlineQueue.composerLock.disabled ? null : handleSend,
    withdraw: onWithdrawPending
  })

  const dictating = Boolean(micActive || micStarting || micProcessing)
  const questionAnswer = useMobileBotQuestionAnswering(
    handleSend,
    { scope: sendSurfaceId, agent, draftKey, inputRef, hasAttachments, dictating },
    !promptOwnsInput && !offlineQueue.composerHidden
  )
  const loadEarlier = useCallback(() => onHistoryLoadEarlier?.(), [onHistoryLoadEarlier])
  // After failure require a tap; automatic near-top retries could spin forever.
  const loadEarlierNearTop =
    historyHasMore && historyOlderPages === 'idle' ? loadEarlier : undefined
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset } = e.nativeEvent
      recordScrollMetrics(e.nativeEvent)
      if (contentOffset.y < 60 && scrollMayLoadEarlier()) {
        loadEarlierNearTop?.()
      }
    },
    [loadEarlierNearTop, scrollMayLoadEarlier, recordScrollMetrics]
  )

  const turnBot = useContext(MobileNativeChatBotIdentityContext)
  const botPaused = useContext(MobileBotPausedContext)
  const drawsChangedFilesCard = showsTurnDiffs && turnBot === null
  const firstScreen = useMobileBotFirstScreen(
    messages,
    transcriptLoading ? null : turnJournal,
    agentWorking === true
  )
  const turns = useMobileNativeChatTurnDisclosure({
    messages: data,
    enabled: true,
    isWorking: subagent.focusedId ? false : agentWorking === true,
    workingStartedAt,
    settledTurns,
    turnJournal,
    thinking: subagent.focusedId ? false : turnIndicator?.thinking === true,
    activityText: subagent.focusedId ? null : (turnIndicator?.activityText ?? null),
    retry: subagent.focusedId ? null : (turnIndicator?.retry ?? null),
    stopping: subagent.focusedId ? false : turnIndicator?.stopping === true,
    waitingOnYou: subagent.focusedId ? false : waitingOnYou,
    receipts,
    scopeKey: subagent.focusedId ? `${sendSurfaceId}\0${subagent.focusedId}` : sendSurfaceId,
    readerAway: tail.readerAway,
    showsTurnDiffs: drawsChangedFilesCard
  })

  const workerReceipts = useMobileWorkerApprovalReceiptPlacement(turns, workerApprovals?.receipts)
  const rowKeys = useMobileNativeChatRowKeys(
    subagent.shownFolded,
    subagent.rowSource,
    transcriptScopeKey,
    turns.presentation
  )
  const disclosures = useMobileNativeChatDisclosures(sendSurfaceId)
  const taskListPredecessors = useMemo(() => nativeChatTaskListPredecessors(data), [data])
  const renderItem = useMobileNativeChatRowRenderer({
    scope: sendSurfaceId,
    rowKeyOf: rowKeys.keyOf,
    runOwners: rowKeys.runOwners,
    taskListPredecessors,
    fontScale,
    structuredActivityUi,
    turns,
    turnJournal,
    agent,
    receipts,
    actionablePromptIds
  })

  const { list } = useMobileBotUpdateList(turns, renderItem, {
    workerReceipts,
    workerDock,
    fontScale,
    keyOf: rowKeys.keyOf,
    itemNavigation
  })
  const itemJump = useMobileNativeChatItemNavigation({
    navigation: itemNavigation,
    rows: list.rows,
    rowKeys,
    ready: status === 'ready',
    hasMore: historyHasMore,
    olderPages: historyOlderPages,
    loadEarlier,
    tail
  })
  const underfill = useMobileNativeChatUnderfill({
    scopeKey: sendSurfaceId,
    foldedPartialTurnKey: turns.foldedPartialTurnKey,
    oldestItemId: turnJournal?.items[0]?.itemId,
    loadEarlier: loadEarlierNearTop && onLoadEarlier
  })
  const headerHasMore = historyHasMore && !(underfill.stopped && historyOlderPages === 'idle')
  const header = mobileNativeChatListHeader(
    headerHasMore,
    historyOlderPages,
    loadEarlier,
    styles,
    t
  )
  // Changing text size, face or spacing relays out every row, so preserve the page’s reading anchor.
  const layoutKey = `${useSystemTextScale()}:${fontScale}:${font}:${lineSpacing}`
  useMobileNativeChatPreviousStops(tail, turns, rowKeys.keyOf, layoutKey)
  // Kept stable, or an unchanged footer would lay the held list out again.
  const readMark = useMemo(
    () => (attentionRead ? <MobileNativeChatReadMark read={attentionRead} /> : null),
    [attentionRead]
  )
  const footer = mobileNativeChatListFooter({
    readMark,
    awaitingInput: subagent.focusedId ? null : awaitingInput,
    liveLine: subagent.focusedId ? null : turns.liveLine,
    promptCardState,
    gapAbove: turns.footerGap,
    agent,
    onToggleReasoning: turns.onToggleReasoning,
    fontScale,
    waitingRows: turns.waitingRows,
    renderRow: renderItem
  })
  // A message being sent has already left the box.
  const offlineKeys = offlineQueue.sends.flatMap(({ id, sending }) => (sending ? [] : [id]))
  const dockKey = [promptCardKey, queueKey, ...offlineKeys].join('\0')
  const emptyAgent = pickedTargetSelection?.agent ?? agent
  const emptyState = mobileNativeChatEmptyState(status, emptyAgent, t, error, sessionLive, clearing)
  const suppressEmptyState = subagent.focusedId != null && !readFailedFinally

  const composerPlaceholder = mobileNativeChatComposerPlaceholder(
    offlineQueue.lockReason,
    t,
    turnIndicator?.afterStop
  )
  const emptyStateView =
    !emptyState || suppressEmptyState ? null : agentInstall && status === 'ready' ? (
      <Install.MobileNativeChatInstallHero install={agentInstall} />
    ) : (
      <MobileNativeChatEmptyStateView copy={emptyState} onRetry={onRetryRead} />
    )

  // The queue sits above a shown prompt card in a closed box, rather than tucking into the composer.
  const lowerContent = (
    <>
      <View style={transcriptInset}>
        <MobileNativeChatPromptStrip prompt={collapsed} />
        <MobileNativeChatPromptStrip prompt={workerApproval.strip} />
        <MobileNativeChatComposerNotices
          lock={{
            lockReason: offlineQueue.lockReason,
            waitingText: composerPlaceholder,
            hostOutage
          }}
          startFailure={agentInstall ? null : startFailure}
          sendError={{ message: banner, onDismiss: onDismissSendError }}
          fontScale={fontScale}
        />
        <MobileNativeChatQueueAbovePromptContext
          value={promptShown || workerApproval.card !== null}
        >
          {trayContent}
          <MobileNativeChatOfflineQueue queue={offlineQueue} agent={agent} sessionId={sessionId} />
        </MobileNativeChatQueueAbovePromptContext>
      </View>
      {workerApproval.card}
      <MobileNativeChatPromptCard
        key={promptKey ?? undefined}
        answering={promptOwnsInput && keyboardInset > 0}
        {...{ askPending, askSendSource, ask, askKey, onDismissAsk, onAnswerAsk }}
        {...{ sendSurfaceId, sessionId, askWait, onCancelAsk, onCancelPrompt, onCollapseAsk }}
        requiresTerminal={askRequiresTerminal}
        {...{ permission, onRespondPermission, question, onAnswerQuestion, onCollapsePrompt }}
        {...{ questionAttachTo, onAnswerInTerminal, notice, collapsedPrompt: collapsed }}
      />
      <Install.MobileNativeChatInstallStrip install={agentInstall} emptyChat={data.length === 0} />
      <DuoRailComposerTop
        keyboardInset={keyboardInset}
        hidden={promptOwnsInput || offlineQueue.composerHidden}
      >
        <MobileNativeChatActivityBar
          list={subagent.taskList}
          subagents={subagent.subagents}
          focused={subagent.focused}
          focusedTranscriptEmpty={subagent.focusedTranscriptEmpty}
          fontScale={fontScale}
          onFocusSubagent={subagent.onFocusSubagent}
        />
        <MobileNativeChatComposerSlot
          {...{ hidden: promptOwnsInput || offlineQueue.composerHidden, readOnly: member }}
          dimmed={agentInstall !== null}
        >
          {questionAnswer.strip}
        <MobileNativeChatDraftComposer
          {...composerFit}
          draftScopeKey={composerScopeKey}
          structured={structuredActivityUi ? structured : null}
          {...{ draftKey, sendSurfaceId, readOnly: member }}
          {...{ onChangeText: onComposerTextChange, onSend: questionAnswer.send }}
          {...{ getSendCompletionGeneration, getComposerEditGeneration, inputRef, sendFollowUp }}
          {...{ steerHead: tray.steerHead, agent, sessionOptions, contextUsage }}
          {...{ onAttachImage, onPasteImages, attachments, onRemoveAttachment }}
          {...{ isAttaching, onMicPress, micActive, micStarting, micProcessing }}
          {...{ dictationMode, onMicPressIn, onMicPressOut }}
          {...{ ...offlineQueue.composerLock, ...Install.mobileInstallComposerLock(agentInstall) }}
          sendDisabled={botPaused || (!structuredActivityUi && hasPrompt)}
          placeholder={questionAnswer.placeholder ?? composerPlaceholder}
          promptSuggestion={hasPrompt || offlineQueue.sends.length ? null : promptSuggestion}
          {...{ filePaths, onNeedFiles, fileReference, skillDiscovery, onNeedSkills }}
          stop={canStop ? { onStop, held: turnIndicator?.stopRequestInFlight === true } : null}
        />
        </MobileNativeChatComposerSlot>
      </DuoRailComposerTop>
    </>
  )

  const transcript =
    status === 'loading' && data.length === 0 ? (
      <MobileStateView
        loading
        title={t('session.nativeChatView.loading', 'Loading conversation…')}
      />
    ) : firstScreen ? (
      <MobileBotFirstScreen firstScreen={firstScreen} />
    ) : (
      <View ref={underlay.wrapRef} style={[styles.listWrap, transcriptInset]}>
        <LoadedContent fill>
          <MobileNativeChatDisclosureContext.Provider value={disclosures}>
            <MobileNativeChatOpenSubagentProvider onOpen={subagent.onFocusSubagent}>
              <MobileBotCardContexts
                typed={handleSend}
                {...{ sessionId, fontScale }}
                answering={questionAnswer.control}
              >
                <MobileNativeChatScrollRootsBoundary
                  {...{ rowKeys, layoutKey, roots: disclosures.roots }}
                >
                  <MobileWorkerApprovalReceiptsContext value={workerReceipts}>
                    <MobileNativeChatChangedFilesCardContext value={drawsChangedFilesCard}>
                      <View
                        ref={underlay.holderRef}
                        style={underlay.holderStyle ?? styles.listFill}
                      >
                        <MobileNativeChatRowList
                          {...list}
                          {...{ tail, rowKeys, footer, emptyStateView, onScroll, layoutKey }}
                          {...{
                            header,
                            hasHeader: historyHasMore === true,
                            onNearTop: loadEarlierNearTop
                          }}
                          onUnderfilled={underfill.fill}
                          turnEnds={turns.turnEnds}
                          onStepsLeft={turns.onStepsLeft}
                          {...{
                            roots: disclosures.roots,
                            contentContainerStyle: styles.listContent
                          }}
                          {...{ itemJump, pinchGesture, promptCardState }}
                        />
                      </View>
                    </MobileNativeChatChangedFilesCardContext>
                  </MobileWorkerApprovalReceiptsContext>
                </MobileNativeChatScrollRootsBoundary>
              </MobileBotCardContexts>
            </MobileNativeChatOpenSubagentProvider>
          </MobileNativeChatDisclosureContext.Provider>
          {/* Rows fade into the canvas under the tabs and above the composer, not at a hard edge; glass lets them run on under both. */}
          {!GLASS_ON ? (
            <>
              <MobileEdgeFade edge="top" color={colors.chatCanvas} />
              <MobileEdgeFade edge="bottom" color={colors.chatCanvas} />
            </>
          ) : null}
          <MobileNativeChatJumpControls
            showJumpToTail={tail.showJumpToTail}
            onJumpToTail={jumpToTail}
            showPreviousMessage={tail.showPreviousMessage}
            onJumpToPrevious={jumpToPreviousMessage}
          />
        </LoadedContent>
      </View>
    )

  return (
    <MobileNativeChatOpenFileContext value={onOpenFile}>
      <GestureHandlerRootView style={styles.gestureRoot}>
        <MobileNativeChatRidingColumn
          testID="native-chat-view"
          style={styles.root}
          keyboardLift={keyboardInset}
          floor={bottomInset}
          isFollowing={tail.pageListProps.isFollowing}
        >
          {readFailedFinally && emptyStateView ? (
            emptyStateView
          ) : (
            <>
              <MobileNativeChatDeliveryContext.Provider value={delivery}>
                {transcript}
              </MobileNativeChatDeliveryContext.Provider>
              <MobileNativeChatDockMotion
                scope={sendSurfaceId}
                dock={dockKey}
                markRows={tail.markRows}
              />
              <MobileNativeChatLowerRegion
                {...{ scopeKey: sendSurfaceId, composerPresent: !promptOwnsInput }}
              >
                {lowerContent}
              </MobileNativeChatLowerRegion>
            </>
          )}
        </MobileNativeChatRidingColumn>
      </GestureHandlerRootView>
    </MobileNativeChatOpenFileContext>
  )
}
