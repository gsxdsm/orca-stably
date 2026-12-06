/* eslint-disable max-lines -- Why: the fork's additions sit beside upstream's in this owner after the upstream merge. */
import { MobileBotFirstScreen, useMobileBotFirstScreen } from './MobileBotFirstScreen'
import { MobileBotCardSendContext } from './transcript/bot-cards/mobile-bot-card-host'
import { mobileNativeChatOtherBotCard } from './transcript/bot-cards/mobile-native-chat-bot-cards'
import { MobileMarkdownBotCardContext } from '../../components/markdown/blocks/mobile-markdown-bot-card-context'
import type { NativeChatDirectiveBotCard } from '../../../../src/shared/native-chat/bot-cards/native-chat-bot-card-kind'
import type { MobileNativeChatViewProps } from './mobile-native-chat-view-props'
import { useMobileNativeChatItemNavigation } from './transcript/viewport/use-mobile-native-chat-item-navigation'
import { MobileStateView } from '../../components/feedback/MobileStateView'
import { useCallback, useContext, useMemo } from 'react'
import { MobileNativeChatBotIdentityContext } from './mobile-native-chat-bot-identity'
import { nativeChatTaskListPredecessors } from '../../../../src/shared/native-chat/input/task-lists/native-chat-task-list-history'
import {
  MobileNativeChatDisclosureContext,
  useMobileNativeChatDisclosures
} from './transcript/viewport/mobile-native-chat-disclosure-store'
import { MobileNativeChatOpenSubagentProvider } from './input/mobile-native-chat-open-subagent'
import { type NativeScrollEvent, type NativeSyntheticEvent, View } from 'react-native'
import { MobileNativeChatSendErrorBanner } from './status/MobileNativeChatSendErrorBanner'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { MobileNativeChatInputLockStatus } from './composer/field/MobileNativeChatInputLockStatus'
import { stylesSheet } from './mobile-native-chat-view-styles'
import { MobileNativeChatComposerMenuHost } from './composer/menus/MobileNativeChatComposerMenuHost'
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
import { MobileNativeChatLiveLine } from './transcript/messages/MobileNativeChatLiveLine'
import { tuiAgentDisplayName } from '../../../../src/shared/agent-launch/catalog/tui-agent-display-names'
import { MobileNativeChatAwaitingInputRow } from './transcript/messages/MobileNativeChatAwaitingInputRow'
import { MobileNativeChatDraftComposer } from './composer/MobileNativeChatDraftComposer'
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
import { useChatBottomFit } from './composer/use-chat-bottom-fit'
import { DuoRailComposerTop, MobileNativeChatJumpControls } from '../duo-rail-jump-controls'
import { MobileEdgeFade } from '../../components/list/MobileEdgeFade'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { useMobileNativeChatPreviousStops } from './transcript/use-mobile-native-chat-previous-stops'
import { MobileNativeChatActivityBar } from './input/MobileNativeChatActivityBar'
import { useMobileNativeChatSubagentTranscript } from './input/use-mobile-native-chat-subagent-transcript'
import { MobileNativeChatRowList } from './transcript/MobileNativeChatRowList'
import { useMobileNativeChatRowRenderer } from './transcript/projection/use-mobile-native-chat-row-renderer'
import { MobileNativeChatOpenFileContext } from './links/mobile-native-chat-open-file-context'
import { MobileNativeChatLowerRegion } from './lower-region/MobileNativeChatLowerRegion'
import { MobileNativeChatQueueAbovePromptContext } from './lower-region/mobile-native-chat-lower-region-context'
import { MobileNativeChatPromptStrip } from './input/prompts/MobileNativeChatPromptStrip'
import { useMobileNativeChatPromptSlot } from './input/prompts/use-mobile-native-chat-prompt-slot'
import { MobileNativeChatOfflineQueue } from './input/queued-messages/MobileNativeChatOfflineQueue'
import { useMobileNativeChatOfflineQueue } from './composer/delivery/use-mobile-native-chat-offline-sends'
import { useThemedStyles } from '../../theme/themed-styles'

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
  transcriptLoading = false,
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
  getSendCompletionGeneration,
  getComposerEditGeneration,
  pending,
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
  structuredComposer: structured = null,
  ask,
  askKey,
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
  workerApprovals,
  promptKey,
  onRespondPermission,
  composerTray: { content: trayContent, composerInputRef: inputRef, ...tray } = NO_COMPOSER_TRAY,
  onOpenFile,
  keyboardInset = 0
}: Props): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { bottomPad, composerFit, transcriptInset } = useChatBottomFit(keyboardInset)
  const rootStyle = [styles.root, { paddingBottom: bottomPad }]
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
    scopeKey: transcriptScopeKey
  })
  const { jumpToTail, recordScrollMetrics, scrollMayLoadEarlier, jumpToPreviousMessage } = tail

  const hasAttachments = Boolean(attachments?.length || structured?.files.length || isAttaching)
  const {
    collapsed,
    promptShown,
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
  // Lock only terminal-backed Send (shown or deferred): it can answer an agent prompt, while drafting is harmless and structured sends queue.
  const expandedPromptOwnsSend = !structuredActivityUi && (promptShown || promptDeferred)
  // The card shows the question (an approval comes first; OMP's card can't), so its pending line steps aside.
  const asksNow = promptShown && (ask != null ? !askRequiresTerminal : permission == null)
  const offlineQueue = useMobileNativeChatOfflineQueue({
    scope: draftKey,
    inputLockReason: inputLockReason ?? null,
    held: structuredActivityUi
      ? status !== 'ready'
      : (ask ?? permission ?? question ?? collapsedPrompt ?? awaitingInput) != null,
    send: onSend
  })
  const handleSend = useCallback(
    async (...send: Parameters<typeof onSend>): Promise<boolean> => {
      // Retire the previous notice before this action can report a new one.
      onClearSendError?.()
      const accepted = await offlineQueue.send(...send)
      if (!accepted) {
        return false
      }
      jumpToTail()
      return true
    },
    [offlineQueue.send, onClearSendError, jumpToTail]
  )

  // A bot card's answer: a card answer on hosts that take one, else typed.
  const sendFromCard = useMemo(() => ({ typed: handleSend, sessionId }), [handleSend, sessionId])
  const drawReplyCard = useCallback(
    (card: NativeChatDirectiveBotCard) =>
      mobileNativeChatOtherBotCard(card, {
        cardId: '',
        timestamp: null,
        fallback: '',
        fontScale
      }),
    [fontScale]
  )
  const loadEarlier = useCallback(() => onHistoryLoadEarlier?.(), [onHistoryLoadEarlier])
  // After failure require a tap; automatic near-top retries could spin forever.
  const loadEarlierNearTop =
    historyHasMore && historyOlderPages === 'idle' ? loadEarlier : undefined

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset } = e.nativeEvent
      recordScrollMetrics(e.nativeEvent)
      // Only reader drags trigger native pagination; tail-pin offsets may also look near-top.
      if (contentOffset.y < 60 && scrollMayLoadEarlier()) {
        loadEarlierNearTop?.()
      }
    },
    [loadEarlierNearTop, scrollMayLoadEarlier, recordScrollMetrics]
  )

  const turnBot = useContext(MobileNativeChatBotIdentityContext)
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
    lineYields: subagent.focusedId ? false : ask != null || permission != null || question != null,
    receipts,
    scopeKey: subagent.focusedId ? `${sendSurfaceId}\0${subagent.focusedId}` : sendSurfaceId,
    showsTurnDiffs: turnBot === null
  })

  const workerReceipts = useMobileWorkerApprovalReceiptPlacement(turns, workerApprovals?.receipts)
  const rowKeys = useMobileNativeChatRowKeys(
    subagent.shownFolded,
    subagent.rowSource,
    transcriptScopeKey,
    turns.presentation
  )
  const itemJump = useMobileNativeChatItemNavigation({
    navigation: itemNavigation,
    rows: turns.listMessages,
    rowKeys,
    ready: status === 'ready',
    hasMore: historyHasMore,
    olderPages: historyOlderPages,
    loadEarlier,
    tail
  })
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

  const liveStatus = subagent.focusedId ? null : awaitingInput === 'unshown' ? (
    <MobileNativeChatAwaitingInputRow subject={null} pending fontScale={fontScale} />
  ) : turns.liveLine ? (
    <MobileNativeChatLiveLine
      line={turns.liveLine}
      waitingOn={agent ? (tuiAgentDisplayName(agent) ?? agent) : null}
      onToggleReasoning={turns.onToggleReasoning}
      fontScale={fontScale}
    />
  ) : null

  const header = mobileNativeChatListHeader(historyHasMore, historyOlderPages, loadEarlier, styles)
  // Changing text size, face or spacing relays out every row, so preserve the page’s reading anchor.
  const layoutKey = `${fontScale}:${font}:${lineSpacing}`
  useMobileNativeChatPreviousStops(tail, turns, rowKeys.keyOf, layoutKey)
  const footer = mobileNativeChatListFooter(liveStatus, turns.waitingRows, renderItem)
  const emptyState = mobileNativeChatEmptyState(status, agent, t, error, sessionLive, clearing)
  const suppressEmptyState = subagent.focusedId != null && !readFailedFinally

  const composerPlaceholder = mobileNativeChatComposerPlaceholder(
    offlineQueue.lockReason,
    t,
    turnIndicator?.afterStop
  )
  const emptyStateView =
    emptyState && !suppressEmptyState ? <MobileNativeChatEmptyStateView copy={emptyState} /> : null

  // The queue sits above a shown prompt card in a closed box, rather than tucking into the composer.
  const lowerContent = (
    <>
      <View style={transcriptInset}>
        <MobileNativeChatPromptStrip prompt={collapsed ?? workerApproval.strip} />
        <MobileNativeChatInputLockStatus
          lockReason={offlineQueue.lockReason}
          waitingText={composerPlaceholder}
          hostOutage={hostOutage}
        />
        <MobileNativeChatSendErrorBanner message={banner} onDismiss={onDismissSendError} />
        <MobileNativeChatQueueAbovePromptContext value={promptShown}>
          {trayContent}
          <MobileNativeChatOfflineQueue queue={offlineQueue} />
        </MobileNativeChatQueueAbovePromptContext>
      </View>
      {workerApproval.card}
      <MobileNativeChatPromptCard
        key={promptKey ?? undefined}
        answering={promptOwnsInput && keyboardInset > 0}
        {...{ askPending, askSendSource, ask, askKey, onDismissAsk, onAnswerAsk }}
        {...{ onCancelAsk, onCancelPrompt, onCollapseAsk }}
        requiresTerminal={askRequiresTerminal}
        {...{ permission, onRespondPermission, question, onAnswerQuestion, onCollapsePrompt }}
        questionAttachTo={questionAttachTo}
        {...{ onAnswerInTerminal, notice }}
        collapsedPrompt={collapsed}
      />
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
        <MobileNativeChatDraftComposer
          {...composerFit}
          draftScopeKey={composerScopeKey}
          structured={structuredActivityUi ? structured : null}
          draftKey={draftKey}
          onChangeText={onComposerTextChange}
          onSend={handleSend}
          sendSurfaceId={sendSurfaceId}
          {...{ getSendCompletionGeneration, getComposerEditGeneration, inputRef, sendFollowUp }}
          steerHead={tray.steerHead}
          {...{ agent, sessionOptions, contextUsage }}
          {...{ onAttachImage, onPasteImages, attachments, onRemoveAttachment }}
          {...{ isAttaching, onMicPress, micActive, micStarting, micProcessing }}
          {...{ dictationMode, onMicPressIn, onMicPressOut }}
          {...offlineQueue.composerLock}
          sendDisabled={expandedPromptOwnsSend}
          placeholder={composerPlaceholder}
          {...{ filePaths, onNeedFiles, fileReference, skillDiscovery, onNeedSkills }}
          stop={canStop ? { onStop, held: turnIndicator?.stopRequestInFlight === true } : null}
        />
      </DuoRailComposerTop>
    </>
  )

  if (readFailedFinally && emptyStateView) {
    return <View style={rootStyle}>{emptyStateView}</View>
  }

  return (
    <MobileNativeChatOpenFileContext value={onOpenFile}>
      <MobileNativeChatComposerMenuHost testID="native-chat-view" style={rootStyle}>
        {status === 'loading' && messages.length === 0 ? (
          <MobileStateView
            loading
            title={t('session.nativeChatView.loading', 'Loading conversation…')}
          />
        ) : firstScreen ? (
          <MobileBotFirstScreen firstScreen={firstScreen} />
        ) : (
          <GestureHandlerRootView style={[styles.listWrap, transcriptInset]}>
            <MobileNativeChatDisclosureContext.Provider value={disclosures}>
              <MobileNativeChatOpenSubagentProvider onOpen={subagent.onFocusSubagent}>
                <MobileBotCardSendContext.Provider value={sendFromCard}>
                  <MobileMarkdownBotCardContext.Provider value={drawReplyCard}>
                    <MobileNativeChatScrollRootsBoundary
                      {...{ rowKeys, layoutKey }}
                      roots={disclosures.roots}
                      runPlacements={rowKeys.runPlacements}
                    >
                      <MobileWorkerApprovalReceiptsContext value={workerReceipts}>
                        <MobileNativeChatRowList
                          {...{
                            tail,
                            rowKeys,
                            renderItem,
                            footer,
                            emptyStateView,
                            onScroll,
                            layoutKey
                          }}
                          {...{
                            header,
                            hasHeader: historyHasMore === true,
                            onNearTop: loadEarlierNearTop
                          }}
                          itemJump={itemJump}
                          rows={turns.listMessages}
                          runs={turns.presentation.workRuns.heads}
                          roots={disclosures.roots}
                          contentContainerStyle={styles.listContent}
                          pinchGesture={pinchGesture}
                          promptCardState={asksNow ? 'shown' : collapsed ? 'folded' : null}
                        />
                      </MobileWorkerApprovalReceiptsContext>
                    </MobileNativeChatScrollRootsBoundary>
                  </MobileMarkdownBotCardContext.Provider>
                </MobileBotCardSendContext.Provider>
              </MobileNativeChatOpenSubagentProvider>
            </MobileNativeChatDisclosureContext.Provider>
            {/* Drawn here, not by the controls, so they stay when the jump buttons move to the rail. */}
            <MobileEdgeFade edge="top" color={colors.chatCanvas} />
            <MobileEdgeFade edge="bottom" color={colors.chatCanvas} />
            <MobileNativeChatJumpControls
              showJumpToTail={tail.showJumpToTail}
              onJumpToTail={jumpToTail}
              showPreviousMessage={tail.showPreviousMessage}
              onJumpToPrevious={jumpToPreviousMessage}
            />
          </GestureHandlerRootView>
        )}
        <MobileNativeChatLowerRegion scopeKey={sendSurfaceId} composerPresent={!promptOwnsInput}>
          {lowerContent}
        </MobileNativeChatLowerRegion>
      </MobileNativeChatComposerMenuHost>
    </MobileNativeChatOpenFileContext>
  )
}
