// A bot's 1Password request in its chat: what it wants, as what, why and for which command, with
// Allow once / Allow in this chat / Deny while it waits, and a one-line receipt once answered. A
// reveal request gets its own red warning: the bot will see the value itself.
import { useState } from 'react'
import { ChevronDown, Ellipsis, KeyRound, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import {
  NativeChatCardActions,
  NativeChatCardAvatar,
  NativeChatCardFrame
} from '@/components/native-chat/NativeChatCardFrame'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { useStableBotRef, type BotRef } from '@/lib/bot-hosts'
import { useNow } from '@/lib/window-activity/use-now'
import {
  secretRefLabel,
  type SecretRequestCard
} from '../../../../../shared/bots/secret-request-card'
import type { SecretRequestView } from '../../../../../shared/secrets/secret-broker-protocol'
import {
  SECRET_GRANT_DEFAULT_MINUTES,
  SECRET_GRANT_MINUTE_CHOICES,
  SECRET_PAUSE_MINUTES
} from '../../../../../shared/secrets/secret-limits'
import { SecretRequestReceipt } from './SecretRequestReceipt'
import { answerSecretRequest, useSecretRequest } from './secret-request-client'
import { minutesLabel, vaultOf } from './secret-request-labels'

function countdown(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function Row({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex gap-3 py-0.5 text-sm">
      <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </div>
  )
}

function PendingCard({ bot, view }: { bot: BotRef; view: SecretRequestView }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const now = useNow(1000)
  const [busy, setBusy] = useState(false)
  const { facts } = view
  const reveal = facts.mode === 'reveal'
  const answer = (
    choice: 'once' | 'chat' | 'deny',
    options: { grant?: number; pause?: number } = {}
  ): void => {
    setBusy(true)
    answerSecretRequest(bot, view.requestId, choice, {
      ...(options.grant ? { grantMinutes: options.grant } : {}),
      ...(options.pause ? { pauseMinutes: options.pause } : {})
    })
      .catch((error: unknown) =>
        toast.error(
          error instanceof Error
            ? error.message
            : t('bots.secrets.card.answerFailed', 'Orca could not send your answer.')
        )
      )
      .finally(() => setBusy(false))
  }
  const where = [
    facts.host,
    facts.itemNumber
      ? t('bots.secrets.card.item', 'item #{{number}}', { number: facts.itemNumber })
      : null
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <NativeChatCardFrame
      avatar={
        <NativeChatCardAvatar>
          <KeyRound className="size-4 text-status-warning-text" />
        </NativeChatCardAvatar>
      }
      title={
        reveal
          ? t('bots.secrets.card.revealTitle', '{{bot}} wants to see a secret', {
              bot: facts.botName
            })
          : t('bots.secrets.card.title', '{{bot}} wants a secret', { bot: facts.botName })
      }
      footer={
        <NativeChatCardActions
          start={
            <span className="text-xs text-muted-foreground">
              {t('bots.secrets.card.expires', 'Expires in {{time}} · then denied', {
                time: countdown(view.expiresAt - now)
              })}
            </span>
          }
        >
          <Button size="sm" disabled={busy} onClick={() => answer('once')}>
            {reveal
              ? t('bots.secrets.card.revealOnce', 'Show it to the bot once')
              : t('bots.secrets.card.allowOnce', 'Allow once')}
          </Button>
          {reveal ? null : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" disabled={busy}>
                  {t('bots.secrets.card.allowChat', 'Allow in this chat for {{minutes}}', {
                    minutes: minutesLabel(SECRET_GRANT_DEFAULT_MINUTES, t)
                  })}
                  <ChevronDown className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {SECRET_GRANT_MINUTE_CHOICES.map((choice) => (
                  <DropdownMenuItem key={choice} onSelect={() => answer('chat', { grant: choice })}>
                    {t('bots.secrets.card.allowChatFor', 'Allow in this chat for {{minutes}}', {
                      minutes: minutesLabel(choice, t)
                    })}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => answer('deny')}>
            {t('bots.secrets.card.deny', 'Deny')}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost-muted"
                disabled={busy}
                aria-label={t('bots.secrets.card.denyMore', 'More ways to deny')}
              >
                <Ellipsis className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => answer('deny', { pause: SECRET_PAUSE_MINUTES })}>
                {t('bots.secrets.card.denyPause', 'Deny and pause its asks for 30 min')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </NativeChatCardActions>
      }
    >
      <div className="text-xs text-muted-foreground">{where}</div>
      <div className="mt-2">
        <Row label={t('bots.secrets.card.secret', 'Secret')}>
          <span className="font-semibold">{secretRefLabel(facts.ref)}</span>
          <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
            {vaultOf(facts.ref)}
          </span>
        </Row>
        <Row label={t('bots.secrets.card.as', 'As')}>
          {reveal ? (
            <span className="font-semibold text-destructive">
              {t('bots.secrets.card.revealValue', 'The value itself, shown to the bot')}
            </span>
          ) : (
            t('bots.secrets.card.asEnv', '{{env}} for one command', { env: facts.envName ?? '' })
          )}
        </Row>
        <Row label={t('bots.secrets.card.lastUse', 'Last use')}>
          {view.lastUsedAt
            ? new Date(view.lastUsedAt).toLocaleString(locale)
            : t('bots.secrets.card.neverUsed', 'Never used by this bot')}
        </Row>
      </div>
      <div className="mt-2 rounded-md bg-muted px-3 py-2 text-sm">“{facts.why}”</div>
      {facts.argv.length > 0 ? (
        <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-background px-3 py-2 font-mono text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">
          {facts.argv.join(' ')}
          {'\n'}
          {t('bots.secrets.card.in', 'in {{cwd}}', { cwd: facts.cwd })}
        </pre>
      ) : null}
      {reveal ? (
        <div className="mt-2 flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t(
              'bots.secrets.card.revealWarning',
              'The bot will see this value. It can land in the chat transcript, the bot’s memory and anything it writes. Allow only what you would paste into the chat yourself.'
            )}
          </span>
        </div>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          {t(
            'bots.secrets.card.injectNote',
            'The bot never sees the value; Orca hides it in the command’s output. Approving trusts this command with it.'
          )}
        </p>
      )}
    </NativeChatCardFrame>
  )
}

function CardForBot({
  card,
  bot,
  fallback
}: {
  card: SecretRequestCard
  bot: BotRef
  fallback: string
}): React.JSX.Element {
  const stable = useStableBotRef(bot)
  const { read } = useSecretRequest(stable, card.requestId)
  if (read.state === 'loading') {
    return <p className="text-sm text-chat-foreground-faint">{fallback}</p>
  }
  if (read.state === 'gone' || read.view.status !== 'pending') {
    return (
      <SecretRequestReceipt
        bot={stable}
        card={card}
        view={read.state === 'ready' ? read.view : null}
      />
    )
  }
  return <PendingCard bot={stable} view={read.view} />
}

export function SecretRequestChatCard({
  card,
  fallback
}: {
  card: SecretRequestCard
  /** The host's line, for a bot this window can't read. */
  fallback: string
}): React.JSX.Element {
  useTranslation()
  const bot = useBots().find((entry) => entry.id === card.botId)
  if (!bot) {
    return <p className="text-sm text-chat-foreground-faint">{fallback}</p>
  }
  return <CardForBot card={card} bot={bot} fallback={fallback} />
}
