import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import type { ReleasedSideInset } from '../layout/released-side-inset'
import { computeActiveTerminalKeyboardLift } from '../terminal/keyboard/terminal-keyboard-avoidance-lift'
import {
  terminalPaneKeyboardLayout,
  type terminalPaneDirection
} from '../terminal/session/pane-layout/mobile-terminal-pane-layout'
import { MountedTerminalPanes } from '../terminal/session/pane-layout/mounted-terminal-lru'
import { TerminalPaneView } from '../terminal/session/pane-layout/TerminalPaneView'
import { terminalAgentAsk } from '../terminal/session/accessory-keys/send-agent-smart-key'
import { sideStripOffset } from './session-side-strip-inset'
import type { MobileSessionGroups } from './mobile-session-groups'

export type MobileSessionTerminalPanesController = Pick<
  MobileSessionGroups,
  | 'connection'
  | 'terminalState'
  | 'terminalPreferences'
  | 'preferenceFocus'
  | 'tabState'
  | 'terminalWebview'
  | 'visiblePanes'
  | 'selection'
  | 'liveInput'
  | 'subscriptions'
  | 'keyboardState'
  | 'fileActions'
  | 'terminalInput'
  | 'accessorySelection'
  | 'panes'
  | 'hostSettings'
  | 'markdownActions'
  | 'terminalSubscriber'
>

export function MobileSessionTerminalPanes({
  controller,
  paneFrame,
  paneDirection,
  stripInset,
  keyboardLift,
  activeTerminalKeyboardLift,
  onOpenUrl
}: {
  controller: MobileSessionTerminalPanesController
  paneFrame: { width: number; height: number }
  paneDirection: ReturnType<typeof terminalPaneDirection>
  stripInset: ReleasedSideInset | null
  keyboardLift: number
  activeTerminalKeyboardLift: number
  onOpenUrl: ComponentProps<typeof TerminalPaneView>['onOpenUrl']
}) {
  const { terminals, terminalKeyboardMetrics } = controller.terminalState
  const { terminalTextScale, terminalFontStyle } = controller.terminalPreferences
  const { commitPinchedTextScale } = controller.preferenceFocus
  const { activeHandle } = controller.tabState
  const {
    terminalSplitActive,
    notifyTerminalPaneFrame,
    handleTerminalInteraction,
    handleTerminalTap,
    setTerminalWebViewRef,
    keepTerminalLastRows,
    handleTerminalWebReady
  } = controller.terminalWebview
  const { visibleTerminalHandles } = controller.visiblePanes
  const { handleTerminalSwipeDown } = controller.liveInput
  const { releaseTerminalDocument, terminalResume } = controller.subscriptions
  const { notifyTerminalCellBoxChange } = controller.keyboardState
  const { handleFileTap } = controller.fileActions
  const { handleTerminalInput, handleTerminalQueryReply } = controller.terminalInput
  const {
    handleSelectionMode,
    handleSelectionCopy,
    handleSelectionEvicted,
    handleClipboardWrite,
    handleModesChanged,
    handleKeyboardAvoidanceMetrics,
    handleHaptic
  } = controller.accessorySelection
  const { getTerminalPaneViewport } = controller.panes
  const { terminalHostSettings } = controller.hostSettings
  const { requestLeaveSession } = controller.markdownActions
  return (
    <View style={[StyleSheet.absoluteFill, sideStripOffset(stripInset)]}>
      <MountedTerminalPanes terminals={terminals} visibleHandles={visibleTerminalHandles}>
        {(terminal) => (
          <TerminalPaneView
            key={terminal.handle}
            handle={terminal.handle}
            asks={
              terminal.handle === activeHandle
                ? terminalAgentAsk(controller.selection.activeSessionTab)
                : null
            }
            active={terminal.handle === activeHandle}
            visible={visibleTerminalHandles.includes(terminal.handle)}
            splitIndex={
              terminalSplitActive && visibleTerminalHandles.includes(terminal.handle)
                ? visibleTerminalHandles.indexOf(terminal.handle)
                : undefined
            }
            splitDirection={paneDirection}
            splitFrame={paneFrame}
            keyboardInset={keyboardLift}
            title={terminal.title}
            onFrame={notifyTerminalPaneFrame}
            keyboardLift={
              terminal.handle !== activeHandle &&
              !(terminalSplitActive && visibleTerminalHandles.includes(terminal.handle))
                ? 0
                : terminalSplitActive
                  ? computeActiveTerminalKeyboardLift({
                      keyboardLift: terminalPaneKeyboardLayout(
                        paneFrame,
                        paneDirection,
                        visibleTerminalHandles.indexOf(terminal.handle),
                        keyboardLift
                      ).occlusion,
                      metrics: terminalKeyboardMetrics.get(terminal.handle),
                      terminalFrameHeight:
                        getTerminalPaneViewport(terminal.handle).terminalFrameRef.current?.height ??
                        0
                    })
                  : activeTerminalKeyboardLift
            }
            terminalTheme={terminal.terminalTheme}
            hostSettings={terminalHostSettings}
            textScale={terminalTextScale}
            fontStyle={terminalFontStyle}
            onTextScaleChange={commitPinchedTextScale}
            onRef={setTerminalWebViewRef}
            onDocumentReleased={releaseTerminalDocument}
            onLeave={keepTerminalLastRows}
            onWebReady={handleTerminalWebReady}
            onCellBoxChange={notifyTerminalCellBoxChange}
            onSelectionMode={handleSelectionMode}
            onSelectionCopy={handleSelectionCopy}
            onSelectionEvicted={handleSelectionEvicted}
            onClipboardWrite={handleClipboardWrite}
            onModesChanged={handleModesChanged}
            onKeyboardAvoidanceMetrics={handleKeyboardAvoidanceMetrics}
            onHaptic={handleHaptic}
            onTerminalInput={handleTerminalInput}
            onTerminalQueryReply={handleTerminalQueryReply}
            onTerminalInteraction={handleTerminalInteraction}
            onTerminalTap={handleTerminalTap}
            onTerminalSwipeDown={handleTerminalSwipeDown}
            onTerminalSwipeBack={requestLeaveSession}
            onFileTap={handleFileTap}
            onOpenUrl={onOpenUrl}
            terminalResume={terminalResume}
            connected={controller.connection.connState === 'connected'}
            onRetry={controller.terminalSubscriber.retryTerminal}
          />
        )}
      </MountedTerminalPanes>
    </View>
  )
}
