/* eslint-disable max-lines -- Why: the active-content switch keeps every surface's props wiring in one place. */
import { MobileSessionBotIdentity } from './native-chat/MobileSessionBotIdentity'
import { MobileBotCardHostProvider } from './native-chat/transcript/bot-cards/MobileBotCardHostProvider'
import { nativeChatTerminalRunner } from './native-chat/native-chat-terminal-runner'
import { useCallback, useMemo, useState } from 'react'
import { terminalPaneDirection } from '../terminal/session/pane-layout/mobile-terminal-pane-layout'
import { Platform, Text, useWindowDimensions, View } from 'react-native'
import { sideStripMargin, useSessionSideStripInset } from './session-side-strip-inset'
import { CircleAlert } from 'lucide-react-native'
import { MobileBrowserTabBody } from '../browser/MobileBrowserTabBody'
import { MobileSessionTerminalPanes } from './MobileSessionTerminalPanes'
import { MobileNativeChatOverlay } from './native-chat/MobileNativeChatOverlayVisibility'
import { useMobileAgentInstall } from './native-chat/install/use-mobile-agent-install'
import { useMobileSessionNativeChatHostOutage } from './native-chat/status/mobile-native-chat-host-outage'
import { MobileAgentMessageProvider } from './native-chat/transcript/agent-messages/MobileAgentMessageProvider'
import { MobileNativeChatForkProvider } from './MobileNativeChatForkProvider'
import { useMobileAgentMessageNavigation } from './use-mobile-agent-message-navigation'
import { MobileNativeChatDictationPreviewContext } from './native-chat/composer/dictation/mobile-native-chat-dictation-preview-context'
import { resolveMobileNativeChatSessionId } from './native-chat/conversation/mobile-native-chat-eligibility'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { stylesSheet } from './mobile-session-styles'
import { ChatToast } from './native-chat/lower-region/ChatToast'
import {
  ChatDockHeightContext,
  useChatDockHeight
} from './native-chat/lower-region/chat-dock-height'
import { useMobileSessionContentKeyboardLift } from '../terminal/session/input-controls/use-mobile-session-keyboard-lift'
import { useOpenUrlInOrca } from '../browser/tab-navigation/use-open-url-in-orca'
import { useMobileTerminalLinkOpen } from '../terminal/session/links/use-mobile-terminal-link-open'
import { BRIDGE_OPEN_INTENT_ROUTE_PARAM } from '../mobile-web-shell/bridge/page-lifecycle/bridge-route-update'
import { useWorkspaceExecutionHost } from '../navigation/workspace-execution-host'
import { useOpenHostAccounts } from '../accounts/use-open-mobile-accounts'
import { useChatAccountSignIn } from '../accounts/sign-in/use-chat-account-sign-in'
import { useHostProfile } from '../host-catalog/use-host-profile'
import { useHostDisplay } from '../host-descriptors/use-host-display'
import { FileReader } from '../files/session-documents/MobileSessionFileReader'
import { useAnnounceShownToast } from '../components/feedback/use-toast-announcer'
import { MobileSessionContentState } from './MobileSessionContentState'
import { MobileTerminalAccountRefusal } from './MobileTerminalAccountRefusal'
import { MobileStateView } from '../components/feedback/MobileStateView'
import { MobileSessionMarkdownPane } from '../files/session-documents/MobileSessionMarkdownReader'
import { workspaceDraftRowKey } from '../drafts/durable-draft-rows'
import type { MobileSessionActiveContentController } from './mobile-session-active-content-controller'

export function MobileSessionActiveContent(props: {
  controller: MobileSessionActiveContentController
  onTerminalHeightChange: (height: number) => void
}) {
  const { controller, onTerminalHeightChange } = props
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const executionHost = useWorkspaceExecutionHost()
  const [paneFrame, setPaneFrame] = useState({ width: 0, height: 0 })
  const [terminalFrame, setTerminalFrame] = useState({ width: 0, height: 0 })
  const { main: stripInset } = useSessionSideStripInset(
    controller.screenLayout.canDockPanel && controller.screenLayout.activePanel !== null
  )
  const paneDirection = terminalPaneDirection(
    paneFrame,
    controller.terminalPreferences.terminalSplitLayout,
    useWindowDimensions().width
  )
  const { hostId, worktreeId } = controller.route
  const { client } = controller.connection
  const { notifyTerminalFrame } = controller.terminalWebview
  const { diffComments, diffCommentBusy } = controller.diffNotes
  const {
    noteAnnouncement,
    addDiffCommentForFile,
    deleteDiffCommentForFile,
    copyDiffCommentsToClipboard,
    sendDiffCommentsToAgent,
    sendingDiffCommentIds
  } = controller.diffNoteActions
  const { createError, openingLinkPageId: openingPage } = controller.creation
  const { dictationMode, dictationEnabled } = controller.dictationSettings
  const { toast: toastContent } = controller.toastState
  const { browserScreencastSupported } = controller.hostFeatures
  const { showToast } = controller.feedback
  const { nativeChatSendError, nativeChatOverlayInputLockReason, nativeChatController } =
    controller.nativeChat
  const {
    dictation,
    chatDictationPreview,
    handleDictationToggle,
    handleDictationPressIn,
    handleDictationPressOut
  } = controller.dictationControls
  const { handleNativeChatFileTap } = controller.fileActions
  const { nativeChatImages, nativeChatStructuredComposer } = controller.attachments
  const {
    activeMarkdownTab,
    activeFileTab,
    activeBrowserTab,
    activePendingTerminalTab,
    isPendingTerminalRecoveryParked,
    pendingTerminalAccountRefusal,
    retryRefusedTerminal
  } = controller.bulkClose
  const { retryPendingTerminalRecovery } = controller.tabReconciliation
  const { showLoadingState, showEmptyState } = controller.presentation
  const { keyboard, keyboardLift, activeTerminalKeyboardLift } =
    useMobileSessionContentKeyboardLift(controller, terminalFrame.height)
  const openUrlInOrca = useOpenUrlInOrca(controller, true)
  const terminalLinks = useMobileTerminalLinkOpen(controller, openUrlInOrca)
  const hostProfile = useHostProfile(hostId)
  const hostTitle = useHostDisplay(hostProfile).title
  const nativeChatHostOutage = useMobileSessionNativeChatHostOutage(controller, hostTitle, t)
  const nativeChatImageSource = useMemo(
    () => (client ? { client, worktreeId } : undefined),
    [client, worktreeId]
  )
  const openNativeChatAccounts = useOpenHostAccounts(controller.route.router, hostId)
  // Accounts open on the paired host, so a chat another server runs offers none.
  const chatAccounts = useChatAccountSignIn({
    client,
    onPairedHost: executionHost === undefined,
    hostName: hostTitle,
    onSignedIn: showToast,
    openAccounts: openNativeChatAccounts
  })
  const navigateToSender = useCallback(
    (senderWorktreeId: string, paneKey: string) => {
      const execution = executionHost ? `&executionHost=${encodeURIComponent(executionHost)}` : ''
      controller.route.router.push(
        `/h/${encodeURIComponent(hostId)}/session/${encodeURIComponent(senderWorktreeId)}?paneKey=${encodeURIComponent(paneKey)}${execution}&${BRIDGE_OPEN_INTENT_ROUTE_PARAM}=1`
      )
    },
    [controller.route.router, hostId, executionHost]
  )
  const openSender = useMobileAgentMessageNavigation(
    client,
    navigateToSender,
    JSON.stringify([hostId, executionHost, worktreeId, controller.selection.activeSessionTab?.id]),
    controller.feedback.showToast,
    controller
  )
  const { presentedConnState, showOfflineState } = controller.presentation
  // Review notes are for working-tree diffs only.
  const agentInstall = useMobileAgentInstall(controller)
  const fileTabTakesNotes =
    activeFileTab?.diffSource === 'staged' || activeFileTab?.diffSource === 'unstaged'
  useAnnounceShownToast(toastContent, !(showLoadingState || showEmptyState || showOfflineState))
  const chatDock = useChatDockHeight()
  const toast = (
    <ChatToast
      message={toastContent}
      // No bar sits under an opening terminal, so the toast itself clears the system bar.
      bottomInset={activePendingTerminalTab ? controller.screenLayout.insets.bottom : 0}
      dock={chatDock}
      floor={controller.screenLayout.insets.bottom}
      lift={keyboardLift}
      keyboard={keyboard}
    />
  )
  const cover =
    showLoadingState || showEmptyState || showOfflineState ? (
      <MobileSessionContentState
        connState={presentedConnState}
        hostName={hostTitle}
        lastTabs={controller.bulkClose.visibleTabs.length > 0 ? { hostId, worktreeId } : null}
        loading={showLoadingState}
        creating={controller.panelRoutes.createTabBusy}
        createError={createError}
        onRetryTabs={() => void retryPendingTerminalRecovery()}
        onNewTab={controller.panelRoutes.handleOpenNewTab}
      />
    ) : activeMarkdownTab ? (
      <View style={styles.markdownFrame}>
        <MobileSessionMarkdownPane
          controller={controller}
          tab={activeMarkdownTab}
          executionHost={executionHost}
          onOpenLink={openUrlInOrca}
          keyboardLift={keyboardLift}
        />
        {toast}
      </View>
    ) : activeFileTab ? (
      <View style={styles.markdownFrame}>
        <FileReader
          documentId={JSON.stringify([hostId, executionHost, worktreeId, activeFileTab.id])}
          client={client}
          worktreeId={worktreeId}
          doc={controller.documents.fileDocs.get(activeFileTab.id)}
          title={activeFileTab.title || t('session.activeContent.fileTitle', 'File')}
          relativePath={activeFileTab.relativePath}
          language={activeFileTab.language}
          noteDraftKey={
            fileTabTakesNotes
              ? workspaceDraftRowKey(
                  'fileNote',
                  { hostId, executionHost, worktreeId },
                  activeFileTab.relativePath
                )
              : undefined
          }
          diffCommentActions={
            fileTabTakesNotes
              ? {
                  comments: diffComments,
                  sendingCommentIds: sendingDiffCommentIds,
                  busy: diffCommentBusy,
                  readAgain: () => controller.documentReaders.readFileTab(activeFileTab),
                  onAdd: addDiffCommentForFile,
                  onDelete: deleteDiffCommentForFile,
                  onCopyAll: copyDiffCommentsToClipboard,
                  onSendAll: sendDiffCommentsToAgent
                }
              : undefined
          }
          keyboardLift={keyboardLift}
        />
        {toast}
      </View>
    ) : activeBrowserTab ? (
      <View style={styles.browserFrame}>
        {/* Why: pane owns imperative frame refs; don't render a stale frame while the old stream effect cleans up. */}
        <MobileBrowserTabBody
          key={activeBrowserTab.browserPageId ?? activeBrowserTab.id}
          // Starting the stream early can exhaust the guest registration timeout before create returns.
          client={openingPage && activeBrowserTab.browserPageId === openingPage ? null : client}
          connState={controller.connection.connState}
          presentedConnState={presentedConnState}
          hostName={executionHost === undefined ? hostTitle : null}
          worktreeId={worktreeId}
          tab={activeBrowserTab}
          screencastSupported={browserScreencastSupported}
          hostSupport={controller.hostFeatures.browserHostSupport}
          keyboardLift={keyboardLift}
          bottomInset={controller.screenLayout.insets.bottom}
          onToast={showToast}
        />
        {toast}
      </View>
    ) : activePendingTerminalTab ? (
      pendingTerminalAccountRefusal ? (
        <MobileTerminalAccountRefusal
          refusal={pendingTerminalAccountRefusal}
          onRetry={retryRefusedTerminal}
        />
      ) : isPendingTerminalRecoveryParked ? (
        <MobileStateView
          icon={CircleAlert}
          title={t(
            'session.activeContent.terminalTakingLonger',
            'Terminal is taking longer than expected'
          )}
          action={{
            label: t('common.retry', 'Retry'),
            onPress: () => void retryPendingTerminalRecovery()
          }}
        />
      ) : (
        <MobileStateView
          loading
          onRetry={() => void retryPendingTerminalRecovery()}
          title={
            activePendingTerminalTab.title ||
            t('session.activeContent.loadingTerminal', 'Loading terminal')
          }
        />
      )
    ) : null
  const covered = cover !== null
  return (
    <View
      // Why: one frame under every branch; react-native-web observes onLayout only on a View that mounts with it.
      style={styles.contentFrame}
      onLayout={(e) => {
        const { height } = e.nativeEvent.layout
        const width = e.nativeEvent.layout.width - (stripInset?.width ?? 0)
        notifyTerminalFrame({ width, height })
        onTerminalHeightChange(Math.floor(height))
        setPaneFrame((previous) =>
          previous.width === width && previous.height === height ? previous : { width, height }
        )
      }}
    >
      {Platform.OS === 'web' ? (
        <View aria-live="polite" pointerEvents="none" style={styles.liveRegion}>
          {noteAnnouncement ? <Text key={noteAnnouncement.id}>{noteAnnouncement.text}</Text> : null}
        </View>
      ) : null}
      <View
        // Kept under every other tab at the size it had, so its terminals come back as they were left.
        aria-hidden={covered}
        pointerEvents={covered ? 'none' : 'auto'}
        style={[styles.terminalFrame, covered && [styles.terminalFrameCovered, terminalFrame]]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout
          if (!covered) {
            setTerminalFrame((previous) =>
              previous.width === width && previous.height === height ? previous : { width, height }
            )
          }
        }}
      >
        {/* Terminals keep clear of a released strip; the chat overlay below fills it. */}
        <MobileSessionTerminalPanes
          {...{
            controller,
            paneFrame,
            paneDirection,
            stripInset,
            keyboardLift,
            activeTerminalKeyboardLift
          }}
          onOpenUrl={terminalLinks.handleTerminalOpenUrl}
        />
        {covered ? null : (
          <ChatDockHeightContext value={chatDock}>
            <MobileNativeChatDictationPreviewContext.Provider value={chatDictationPreview}>
              <MobileAgentMessageProvider
                key={JSON.stringify([hostId, executionHost, worktreeId])}
                {...{ hostId, executionHost, worktreeId, open: openSender }}
                tabs={controller.tabState.sessionTabs}
                terminals={controller.terminalState.terminals}
                scopeKey={nativeChatImageSource}
              >
                <MobileNativeChatForkProvider controller={controller}>
                  <MobileBotCardHostProvider {...{ client, hostId, executionHost, hostTitle }}>
                    <MobileSessionBotIdentity controller={controller}>
                      <MobileNativeChatOverlay
                        controller={nativeChatController}
                        imageSource={nativeChatImageSource}
                        hostId={hostId}
                        executionHost={executionHost}
                        worktreePath={controller.workspace.worktreePath}
                        worktreeHostId={controller.workspace.worktreeHostId}
                        connState={controller.connection.connState}
                        activeSessionTabId={controller.selection.activeSessionTab?.id}
                        onOpenFile={handleNativeChatFileTap}
                        images={nativeChatImages}
                        structuredComposer={nativeChatStructuredComposer}
                        onMicPress={dictationEnabled ? handleDictationToggle : undefined}
                        micActive={dictation.isStarting || dictation.isRecording}
                        micStarting={dictation.isStarting}
                        micProcessing={dictation.isProcessing}
                        dictationMode={dictationMode}
                        onMicPressIn={handleDictationPressIn}
                        onMicPressOut={handleDictationPressOut}
                        inputLockReason={nativeChatOverlayInputLockReason}
                        sendErrorMessage={nativeChatSendError.message}
                        onClearSendError={nativeChatSendError.clear}
                        sendSurfaceId={controller.nativeChat.nativeChatScopeKey ?? ''}
                        sessionId={resolveMobileNativeChatSessionId(
                          controller.selection.activeSessionTab
                        )}
                        worktreeId={worktreeId}
                        getSendCompletionGeneration={
                          controller.nativeChat.getSendCompletionGeneration
                        }
                        keyboardInset={keyboardLift}
                        // A workspace routed to another server stops with that server, whose name the phone lacks.
                        hostName={executionHost === undefined && hostProfile ? hostTitle : null}
                        onOpenUrlInOrca={openUrlInOrca}
                        linkOpenMode={controller.terminalPreferences.linkOpenMode}
                        hostOutage={nativeChatHostOutage}
                        agentInstall={agentInstall}
                        onRunInTerminal={nativeChatTerminalRunner(controller)}
                        onOpenAccounts={chatAccounts.openAccounts}
                        accountSignIn={chatAccounts.accountSignIn}
                        onToast={controller.feedback.showToast}
                      />
                    </MobileSessionBotIdentity>
                  </MobileBotCardHostProvider>
                </MobileNativeChatForkProvider>
              </MobileAgentMessageProvider>
            </MobileNativeChatDictationPreviewContext.Provider>
            {terminalLinks.terminalLinkSheet}
            {chatAccounts.sheet}
          </ChatDockHeightContext>
        )}
      </View>
      {covered ? (
        <View style={[styles.contentFrame, sideStripMargin(stripInset)]}>{cover}</View>
      ) : null}
      {/* One toast for both, so its live region is there before a refused close switches back. */}
      {!covered || activePendingTerminalTab ? toast : null}
    </View>
  )
}
