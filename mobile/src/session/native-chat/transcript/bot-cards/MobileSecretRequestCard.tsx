// A bot's 1Password request in its chat, as the desktop's SecretRequestChatCard. The phone answers
// with its own Face ID key: the decision is signed on the device and the broker checks it against the
// enrolled key, so neither the host nor a bot can answer for the phone.
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { KeyRound } from 'lucide-react-native'
import {
  secretRefLabel,
  type SecretRequestCard
} from '../../../../../../src/shared/bots/secret-request-card'
import { secretDecisionText } from '../../../../../../src/shared/secrets/secret-signed-message'
import {
  SECRET_GRANT_MINUTE_CHOICES,
  SECRET_PAUSE_MINUTES
} from '../../../../../../src/shared/secrets/secret-limits'
import type { Translate } from '../../../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { useSecretApprover } from '../../../../platform/secret-approver/secret-approver'
import { spacing, typography } from '../../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../../theme/themed-styles'
import { useMobileColors } from '../../../../theme/use-mobile-color-scheme'
import { scaledType } from '../messages/mobile-native-chat-message-styles'
import { MobileNativeChatNoticePill } from '../notices/MobileNativeChatNoticePill'
import { MobileBotCardActions } from './MobileBotCardFrame'
import { useComposioCall } from './MobileComposioCardParts'
import {
  MobileGoogleSetupError,
  MobileGoogleSetupFrame,
  MobileGoogleSetupMuted
} from './MobileGoogleSetupCardParts'
import { useMobileBotCardHost } from './mobile-bot-card-host'
import { MobileSecretEnroll, MobileSecretReceipt, minutesLabel } from './MobileSecretRequestParts'
import { secretDecide, useMobileSecretRequest } from './mobile-secret-request-store'

type Choice = 'once' | 'chat' | 'deny'

function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) {
      return
    }
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running])
  return now
}

function countdown(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function faceIdReason(t: Translate, choice: Choice, bot: string, what: string): string {
  return choice === 'deny'
    ? t('chat.botCards.secret.faceIdDeny', 'Deny {{bot}} the secret {{what}}', { bot, what })
    : t('chat.botCards.secret.faceIdAllow', 'Let {{bot}} use the secret {{what}}', { bot, what })
}

export function MobileSecretRequestCard({
  card,
  fallback,
  fontScale
}: {
  card: SecretRequestCard
  fallback: string
  fontScale: number
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const host = useMobileBotCardHost()
  const approver = useSecretApprover()
  const client = host?.client ?? null
  const { view, access, unread, reread } = useMobileSecretRequest(client, card.requestId)
  const [phoneKey, setPhoneKey] = useState<{ keyId: string; publicKey: string } | null>(null)
  const { busy, error, setError, run } = useComposioCall()
  const pending = view?.status === 'pending'
  const now = useNow(pending)

  useEffect(() => {
    if (pending && approver.available && !phoneKey) {
      approver.key().then(setPhoneKey, () => setPhoneKey(null))
    }
  }, [pending, approver, phoneKey])

  if (!client || (!view && unread)) {
    return (
      <Text style={[styles.fallback, scaledType(typography.bodySize, fontScale)]}>{fallback}</Text>
    )
  }
  const facts = view?.facts
  const reveal = (facts?.mode ?? card.mode) === 'reveal'
  const what = secretRefLabel(facts?.ref ?? card.ref)
  const bot = facts?.botName ?? card.botName
  const approvers = access?.broker?.approvers ?? []
  const enrolled = phoneKey ? approvers.some((entry) => entry.id === phoneKey.keyId) : false

  const answer = (choice: Choice, grantMinutes: number | null, pauseMinutes: number | null) =>
    void run(async () => {
      if (!view) {
        return
      }
      const signedAt = Date.now()
      const message = secretDecisionText({
        requestId: view.requestId,
        requestHash: view.requestHash,
        choice,
        grantMinutes,
        pauseMinutes,
        signedAt
      })
      const signed = await approver.sign(message, faceIdReason(t, choice, bot, what))
      if (!signed) {
        setError(t('chat.botCards.secret.cancelled', 'Face ID was cancelled. Nothing was sent.'))
        return
      }
      secretDecide.interpret(
        await secretDecide.request(client, {
          requestId: view.requestId,
          choice,
          grantMinutes,
          pauseMinutes,
          signed: { keyId: signed.keyId, signedAt, signature: signed.signature }
        })
      )
      reread()
    })

  const title = reveal
    ? t('chat.botCards.secret.revealTitle', '{{bot}} asks to see a secret', { bot })
    : t('chat.botCards.secret.title', '{{bot}} wants to use a secret', { bot })
  const trailing =
    pending && view
      ? t('chat.botCards.secret.expires', 'Expires in {{time}}', {
          time: countdown(view.expiresAt - now)
        })
      : null
  return (
    <MobileGoogleSetupFrame
      titleLines={2}
      avatar={<KeyRound size={14} color={colors.textMuted} />}
      heading={t('chat.botCards.secret.heading', '1Password · {{host}}', {
        host: facts?.host ?? host?.hostLabel ?? ''
      })}
      trailing={trailing}
      trailingTone={pending ? 'ask' : undefined}
      title={title}
      fontScale={fontScale}
    >
      <Row label={t('chat.botCards.secret.secret', 'Secret')} value={what} fontScale={fontScale} />
      <Row
        label={t('chat.botCards.secret.as', 'As')}
        value={
          reveal
            ? t('chat.botCards.secret.shownToBot', 'Shown to the bot')
            : (facts?.envName ?? card.envName ?? '')
        }
        fontScale={fontScale}
      />
      {facts ? (
        <>
          <Text style={[styles.why, scaledType(typography.bodySize, fontScale)]}>
            “{facts.why}”
          </Text>
          {facts.argv.length > 0 ? (
            <Text style={[styles.command, scaledType(typography.metaSize, fontScale)]}>
              {facts.argv.join(' ')}
            </Text>
          ) : null}
        </>
      ) : null}
      {pending ? (
        <>
          {reveal ? (
            <Text style={[styles.warning, scaledType(typography.metaSize, fontScale)]}>
              {t(
                'chat.botCards.secret.revealWarning',
                'The bot will see the value itself, and it may end up in this chat’s transcript.'
              )}
            </Text>
          ) : (
            <MobileGoogleSetupMuted
              text={t(
                'chat.botCards.secret.injectNote',
                'The bot never sees the value: Orca hands it to this one command and hides it in the output.'
              )}
              fontScale={fontScale}
            />
          )}
          {!approver.available ? (
            <MobileGoogleSetupMuted
              text={t(
                'chat.botCards.secret.updateApp',
                'Update the Orca app to answer with Face ID, or answer on your computer.'
              )}
              fontScale={fontScale}
            />
          ) : phoneKey && access && !enrolled ? (
            <MobileSecretEnroll phoneKey={phoneKey} fontScale={fontScale} />
          ) : (
            <MobileBotCardActions>
              <MobileNativeChatNoticePill
                label={
                  reveal
                    ? t('chat.botCards.secret.revealOnce', 'Show it to the bot once')
                    : t('chat.botCards.secret.once', 'Allow once')
                }
                primary
                disabled={busy}
                onPress={() => answer('once', null, null)}
              />
              {reveal
                ? null
                : SECRET_GRANT_MINUTE_CHOICES.map((minutes) => (
                    <MobileNativeChatNoticePill
                      key={minutes}
                      label={t('chat.botCards.secret.chat', 'In this chat {{time}}', {
                        time: minutesLabel(minutes, t)
                      })}
                      disabled={busy}
                      onPress={() => answer('chat', minutes, null)}
                    />
                  ))}
              <MobileNativeChatNoticePill
                label={t('chat.botCards.secret.deny', 'Deny')}
                disabled={busy}
                onPress={() => answer('deny', null, null)}
              />
              <MobileNativeChatNoticePill
                label={t('chat.botCards.secret.denyPause', 'Deny and pause {{time}}', {
                  time: minutesLabel(SECRET_PAUSE_MINUTES, t)
                })}
                disabled={busy}
                onPress={() => answer('deny', null, SECRET_PAUSE_MINUTES)}
              />
            </MobileBotCardActions>
          )}
        </>
      ) : view ? (
        <MobileSecretReceipt
          client={client}
          view={view}
          approvers={approvers}
          now={now}
          onChanged={reread}
          fontScale={fontScale}
        />
      ) : null}
      <MobileGoogleSetupError text={error} fontScale={fontScale} />
    </MobileGoogleSetupFrame>
  )
}

function Row({
  label,
  value,
  fontScale
}: {
  label: string
  value: string
  fontScale: number
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  return (
    <View style={styles.row}>
      <Text style={[styles.label, scaledType(typography.metaSize, fontScale)]}>{label}</Text>
      <Text style={[styles.value, scaledType(typography.metaSize, fontScale)]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  fallback: { color: colors.textMuted },
  row: { flexDirection: 'row', gap: spacing.sm },
  label: { width: 56, color: colors.textMuted },
  value: { flex: 1, color: colors.textPrimary, fontFamily: typography.monoFamily },
  why: { color: colors.textSecondary, fontStyle: 'italic' },
  command: { color: colors.textMuted, fontFamily: typography.monoFamily },
  warning: { color: colors.statusRed, fontWeight: '600' }
}))
