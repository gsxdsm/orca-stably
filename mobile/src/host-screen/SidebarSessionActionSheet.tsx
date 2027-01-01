import { useEffect, useState } from 'react'
import { ActionSheetContent } from '../components/sheets/ActionSheetModal'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { ConfirmContent } from '../components/sheets/ConfirmModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useThemedStyles } from '../theme/themed-styles'
import { hostScreenStylesSheet } from './host-screen-styles'
import type { SidebarSessionAction } from './sidebar-session-action'
import { FORK_SIDEBAR_SESSIONS_ENABLED } from '#shared/fork-sidebar-sessions-flag'

type Props = {
  session: SidebarSessionAction | null
  onDismiss: () => void
  onOpen: (session: SidebarSessionAction) => void
  onCloseSession: (session: SidebarSessionAction) => void
}

export function SidebarSessionActionSheet(props: Props) {
  if (!FORK_SIDEBAR_SESSIONS_ENABLED) {
    return null
  }
  return <SidebarSessionActionSheetContent {...props} />
}

function SidebarSessionActionSheetContent({ session, onDismiss, onOpen, onCloseSession }: Props) {
  const sessionKey = session ? `${session.worktree.worktreeId}\0${session.paneKey}` : null
  const [phase, setPhase] = useState<{ key: string; closing: boolean } | null>(null)
  // The drawer stays mounted, so a leftover confirm step would reopen on the next long-press.
  useEffect(() => {
    if (session === null) {
      setPhase(null)
    }
  }, [session])
  const confirming = phase?.key === sessionKey && sessionKey !== null
  const closing = confirming && phase?.closing === true
  const confirmClose = () => {
    if (!session || !sessionKey || closing) {
      return
    }
    setPhase({ key: sessionKey, closing: true })
    onCloseSession(session)
  }

  return (
    <BottomDrawer visible={session != null} onClose={onDismiss}>
      {session == null ? null : (
        <SessionSheetBody
          session={session}
          confirming={confirming}
          closing={closing}
          onOpen={onOpen}
          onConfirm={confirmClose}
          onAskConfirm={() => {
            if (sessionKey) {
              setPhase({ key: sessionKey, closing: false })
            }
          }}
          onCancelConfirm={() => setPhase(null)}
        />
      )}
    </BottomDrawer>
  )
}

function SessionSheetBody({
  session,
  confirming,
  closing,
  onOpen,
  onAskConfirm,
  onCancelConfirm,
  onConfirm
}: {
  session: SidebarSessionAction
  confirming: boolean
  closing: boolean
  onOpen: (session: SidebarSessionAction) => void
  onAskConfirm: () => void
  onCancelConfirm: () => void
  onConfirm: () => void
}) {
  const t = useMobileTranslation()
  if (confirming) {
    return (
      <SessionCloseConfirm
        label={session.label}
        closing={closing}
        onCancel={onCancelConfirm}
        onConfirm={onConfirm}
      />
    )
  }
  return (
    <ActionSheetContent
      title={session.label}
      titleLines={2}
      actions={[
        {
          id: 'open',
          label: t('hostScreen.hostScreenOverlays.openSession', 'Open {{name}}', {
            name: session.label
          }),
          lines: 2,
          onPress: () => onOpen(session)
        },
        {
          id: 'close',
          label: t('common.close', 'Close'),
          destructive: true,
          onPress: onAskConfirm
        }
      ]}
    />
  )
}

function SessionCloseConfirm({
  label,
  closing,
  onCancel,
  onConfirm
}: {
  label: string
  closing: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const styles = useThemedStyles(hostScreenStylesSheet)
  const t = useMobileTranslation()
  return (
    <ConfirmContent
      title={t('common.close', 'Close')}
      message={t('hostScreen.hostScreenOverlays.closeSessionConfirm', 'Close "{{name}}"?', {
        name: label
      })}
      confirmLabel={t('common.close', 'Close')}
      destructive
      confirmInSheet={{ ready: true, busy: closing }}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
