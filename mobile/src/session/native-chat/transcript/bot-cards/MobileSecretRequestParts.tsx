// The phone's secret request card, answered: what was chosen and on which device, with Revoke for a
// live grant and Unpause for a paused bot; and the one-time step that enrols this phone's key.
import { useState } from 'react'
import { Text } from 'react-native'
import { Copy } from 'lucide-react-native'
import { secretAdminText } from '../../../../../../src/shared/secrets/secret-signed-message'
import type { Translate } from '../../../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { useClipboardWriter } from '../../../../platform/clipboard/clipboard'
import { useSecretApprover } from '../../../../platform/secret-approver/secret-approver'
import { typography } from '../../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../../theme/themed-styles'
import type { RpcClient } from '../../../../transport/rpc/rpc-client-contract'
import { scaledType } from '../messages/mobile-native-chat-message-styles'
import { MobileNativeChatNoticePill } from '../notices/MobileNativeChatNoticePill'
import { MobileBotCardActions } from './MobileBotCardFrame'
import { useComposioCall } from './MobileComposioCardParts'
import {
  MobileGoogleSetupError,
  MobileGoogleSetupMuted,
  MobileGoogleSetupReceipt
} from './MobileGoogleSetupCardParts'
import {
  secretRevoke,
  secretUnpause,
  type MobileSecretRequestView
} from './mobile-secret-request-store'

/** "15 min", "1 h", "4 h". */
export function minutesLabel(minutes: number, t: Translate): string {
  return minutes >= 60 && minutes % 60 === 0
    ? t('chat.botCards.secret.hours', '{{count}} h', { count: minutes / 60 })
    : t('chat.botCards.secret.minutes', '{{count}} min', { count: minutes })
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function MobileSecretReceipt({
  client,
  view,
  approvers,
  now,
  onChanged,
  fontScale
}: {
  client: RpcClient
  view: MobileSecretRequestView
  approvers: { id: string; name: string }[]
  now: number
  onChanged: () => void
  fontScale: number
}): React.JSX.Element {
  const t = useMobileTranslation()
  const approver = useSecretApprover()
  const { busy, error, setError, run } = useComposioCall()
  const device =
    approvers.find((entry) => entry.id === view.decidedBy)?.name ?? view.decidedBy ?? ''
  const grant = view.grant
  const liveGrant = grant && grant.expiresAt > now ? grant : null
  const paused = view.pausedUntil && view.pausedUntil > now ? view.pausedUntil : null
  const botId = view.facts.botId
  let text: string
  if (view.status === 'expired') {
    text = t('chat.botCards.secret.expired', 'Expired: nobody answered, so it was denied')
  } else if (view.choice === 'deny') {
    text = paused
      ? t(
          'chat.botCards.secret.deniedPaused',
          'Denied on {{device}} · asks paused until {{time}}',
          {
            device,
            time: clock(paused)
          }
        )
      : device
        ? t('chat.botCards.secret.denied', 'Denied on {{device}}', { device })
        : t('chat.botCards.secret.deniedLocked', 'Denied: secret access was locked')
  } else if (view.choice === 'chat' && grant) {
    text = liveGrant
      ? t(
          'chat.botCards.secret.allowedChat',
          'Allowed in this chat until {{time}} · from {{device}}',
          {
            time: clock(liveGrant.expiresAt),
            device
          }
        )
      : t('chat.botCards.secret.grantEnded', 'Allowed in this chat · grant ended')
  } else if (view.choice === 'once') {
    text =
      view.facts.mode === 'reveal'
        ? t('chat.botCards.secret.revealed', 'Shown to the bot once · from {{device}}', { device })
        : t('chat.botCards.secret.allowedOnce', 'Allowed once · from {{device}}', { device })
  } else {
    text = t('chat.botCards.secret.closed', 'Closed')
  }
  const revoke = () =>
    void run(async () => {
      if (!liveGrant) {
        return
      }
      secretRevoke.interpret(await secretRevoke.request(client, { grantId: liveGrant.grantId }))
      onChanged()
    })
  const unpause = () =>
    void run(async () => {
      if (!botId) {
        return
      }
      const signedAt = Date.now()
      const signed = await approver.sign(
        secretAdminText('unpause', botId, signedAt),
        t('chat.botCards.secret.faceIdUnpause', 'Let {{bot}} ask for secrets again', {
          bot: view.facts.botName
        })
      )
      if (!signed) {
        setError(t('chat.botCards.secret.cancelled', 'Face ID was cancelled. Nothing was sent.'))
        return
      }
      secretUnpause.interpret(
        await secretUnpause.request(client, {
          botId,
          signed: { keyId: signed.keyId, signedAt, signature: signed.signature }
        })
      )
      onChanged()
    })
  return (
    <>
      <MobileGoogleSetupReceipt text={text} fontScale={fontScale} />
      {liveGrant || (paused && approver.available) ? (
        <MobileBotCardActions>
          {liveGrant ? (
            <MobileNativeChatNoticePill
              label={t('chat.botCards.secret.revoke', 'Revoke')}
              disabled={busy}
              onPress={revoke}
            />
          ) : null}
          {paused && approver.available ? (
            <MobileNativeChatNoticePill
              label={t('chat.botCards.secret.unpause', 'Unpause')}
              disabled={busy}
              onPress={unpause}
            />
          ) : null}
        </MobileBotCardActions>
      ) : null}
      <MobileGoogleSetupError text={error} fontScale={fontScale} />
    </>
  )
}

/** The phone's key isn't one the broker trusts yet: the owner enrols it once, with sudo on the Mac. */
export function MobileSecretEnroll({
  phoneKey,
  fontScale
}: {
  phoneKey: { keyId: string; publicKey: string }
  fontScale: number
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const clipboard = useClipboardWriter()
  const [copied, setCopied] = useState(false)
  const command = `sudo /Library/OrcaSecrets/enroll-approver.sh add --id ${phoneKey.keyId} --kind phone --name iPhone --key ${phoneKey.publicKey}`
  return (
    <>
      <MobileGoogleSetupMuted
        text={t(
          'chat.botCards.secret.enroll',
          'To answer from this phone, enrol its Face ID key once. Run this on your Mac, or answer on your computer:'
        )}
        fontScale={fontScale}
      />
      <Text selectable style={[styles.command, scaledType(typography.metaSize, fontScale)]}>
        {command}
      </Text>
      <MobileBotCardActions>
        <MobileNativeChatNoticePill
          label={
            copied
              ? t('chat.botCards.secret.copied', 'Copied')
              : t('chat.botCards.secret.copy', 'Copy command')
          }
          Icon={Copy}
          onPress={() => void clipboard.writeText(command).then(() => setCopied(true))}
        />
      </MobileBotCardActions>
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  command: { color: colors.textSecondary, fontFamily: typography.monoFamily }
}))
