// A settled secret request as one line: allowed (by which device, with Revoke while a chat grant
// lasts), denied (with Unpause when it paused the bot), or expired, which Orca counts as denied.
import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { BotRef } from '@/lib/bot-hosts'
import { useNow } from '@/lib/window-activity/use-now'
import { cn } from '@/lib/class-names'
import {
  secretRefLabel,
  type SecretRequestCard
} from '../../../../../shared/bots/secret-request-card'
import type { SecretRequestView } from '../../../../../shared/secrets/secret-broker-protocol'
import { revokeSecretGrant, unpauseSecretAsks } from './secret-request-client'
import { minutesLabel } from './secret-request-labels'

function LinkButton({
  onClick,
  children
}: {
  onClick: () => Promise<unknown>
  children: React.ReactNode
}): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      disabled={busy}
      className="ml-auto shrink-0 text-xs font-medium underline underline-offset-2 hover:text-foreground disabled:opacity-50"
      onClick={() => {
        setBusy(true)
        onClick()
          .catch((error: unknown) =>
            toast.error(error instanceof Error ? error.message : String(error))
          )
          .finally(() => setBusy(false))
      }}
    >
      {children}
    </button>
  )
}

export function SecretRequestReceipt({
  bot,
  card,
  view
}: {
  bot: BotRef
  card: SecretRequestCard
  view: SecretRequestView | null
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const now = useNow(30_000)
  const what = secretRefLabel(view?.facts.ref ?? card.ref)
  let tone = 'text-muted-foreground'
  let word: string
  let detail: string
  let action: React.ReactNode = null
  if (!view) {
    word = t('bots.secrets.receipt.closed', 'Closed')
    detail = t(
      'bots.secrets.receipt.gone',
      '{{what}} · the secret broker no longer has this request',
      {
        what
      }
    )
  } else if (view.status === 'approved') {
    tone = 'text-status-success'
    const grant = view.grant
    const live = grant !== null && grant.expiresAt > now && grant.reads < grant.maxReads
    word =
      view.choice === 'chat' && grant
        ? t('bots.secrets.receipt.allowedChat', 'Allowed in this chat for {{minutes}}', {
            minutes: minutesLabel(
              Math.round((grant.expiresAt - (view.decidedAt ?? now)) / 60_000) || 1,
              t
            )
          })
        : view.facts.mode === 'reveal'
          ? t('bots.secrets.receipt.revealed', 'Shown to the bot once')
          : t('bots.secrets.receipt.allowedOnce', 'Allowed once')
    detail = t('bots.secrets.receipt.from', '{{what}} · from {{device}}', {
      what,
      device: view.decidedBy ?? '?'
    })
    if (view.choice === 'chat' && grant && !live) {
      detail += ` · ${t('bots.secrets.receipt.grantEnded', 'grant ended')}`
    }
    if (live && grant) {
      action = (
        <LinkButton onClick={() => revokeSecretGrant(bot, grant.grantId)}>
          {t('bots.secrets.receipt.revoke', 'Revoke')}
        </LinkButton>
      )
    }
  } else if (view.status === 'expired') {
    tone = 'text-status-warning-text'
    word = t('bots.secrets.receipt.expired', 'Expired')
    detail = t(
      'bots.secrets.receipt.expiredDetail',
      '{{what}} · nobody answered in {{minutes}}, so Orca denied it',
      { what, minutes: minutesLabel(Math.round(view.facts.waitSeconds / 60), t) }
    )
  } else {
    tone = 'text-destructive'
    word = t('bots.secrets.receipt.denied', 'Denied')
    detail = view.decidedBy
      ? t('bots.secrets.receipt.deniedOn', '{{what}} · denied on {{device}}', {
          what,
          device: view.decidedBy
        })
      : t('bots.secrets.receipt.deniedLocked', '{{what}} · secret access was locked', { what })
    if (view.pausedUntil && view.pausedUntil > now) {
      detail += ` · ${t('bots.secrets.receipt.paused', '{{bot}}’s asks are paused until {{time}}', {
        bot: view.facts.botName,
        time: new Date(view.pausedUntil).toLocaleTimeString(locale, {
          hour: 'numeric',
          minute: '2-digit'
        })
      })}`
      action = (
        <LinkButton onClick={() => unpauseSecretAsks(bot, view.facts.botId)}>
          {t('bots.secrets.receipt.unpause', 'Unpause')}
        </LinkButton>
      )
    }
  }
  return (
    <div className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm">
      <KeyRound className="size-4 shrink-0 text-status-warning-text" />
      <span className={cn('shrink-0 font-semibold', tone)}>{word}</span>
      <span className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">· {detail}</span>
      {action}
    </div>
  )
}
