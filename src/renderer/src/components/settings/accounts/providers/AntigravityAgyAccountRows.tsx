import { AlertCircle, Eye, RefreshCw, Save, Trash2 } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type {
  AntigravityAccountState,
  AntigravityAccountSummary
} from '../../../../../../shared/agent-accounts/antigravity/antigravity-account-types'
import type { ProviderRateLimits } from '../../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { getOptionalEmailAccountPrimaryLabel } from '../../../../../../shared/agent-accounts/managed-account-display-names'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { Button } from '../../../ui/button'
import { AntigravityAccountSignIn } from './AntigravityAccountSignIn'
import type { AntigravityChatSignInControls } from '../../../provider-accounts/use-antigravity-chat-sign-in'
import { AccountCard, AccountCardPlaceholder, AccountCardTag } from '../account-card'
import * as agyUsage from './AntigravityAccountUsage'
import { AccountRenameButton } from '../account-rename-button'
import { AccountRowActionButton, SavedAccountList } from '../provider-account-list'
import { joinAccountDetails } from '../scope/accounts-pane-runtime'

export type AntigravityAccountAction =
  | 'List'
  | 'ReadCurrent'
  | 'AddCurrent'
  | 'Select'
  | 'Remove'
  | 'Usage'

/** A failed account action, shown on the card it acted on: a saved account, or agy's current login. */
export type AntigravityAccountError = { message: string; accountId: string | null }

/** agy's Google logins, which agy in the terminal and Google-account chats share: the current
 *  login, then saved accounts. With `signIn`, signing in and adding an account run in Orca. */
export function AntigravityAgyAccountRows({
  state,
  usage,
  usageEnabled = true,
  error,
  busy,
  windowsHost,
  run,
  reorder,
  renamingAccountIds,
  onRename,
  signIn
}: {
  state: AntigravityAccountState | null
  usage: ProviderRateLimits | null
  usageEnabled?: boolean
  error: AntigravityAccountError | null
  busy: boolean
  windowsHost: boolean
  run: (action: AntigravityAccountAction, accountId?: string) => void
  reorder?: (accountIds: string[]) => void
  renamingAccountIds?: ReadonlySet<string>
  onRename?: (account: AntigravityAccountSummary) => void
  /** This host's in-app agy sign-in; absent where Orca can't run it (a WSL distro). */
  signIn?: AntigravityChatSignInControls
}): React.JSX.Element {
  const renderUsageButton = (reading: ProviderRateLimits | null | undefined) =>
    usageEnabled ? (
      <agyUsage.AntigravityAccountUsageButton
        reading={reading}
        busy={busy}
        refresh={() => run('Usage')}
      />
    ) : null
  const t = useTranslate()
  const locale = useIntlLocale()
  const signingIn = signIn?.ownFlow === true
  const signInAlert = signIn?.alert ? <ActionError message={signIn.alert} /> : null
  // Until Orca reads agy's login it can't tell which account holds it, so nothing changed yet.
  const unread = state?.currentAccount?.unread === true
  // agy's login, saved or not, that is expired for good: agy renews an expired access token on its
  // next run, unless it signs in with gcloud, has no refresh token, or says it's signed out.
  const current = state?.currentAccount
  const currentExpiredAt =
    current?.expiredAt !== undefined &&
    (current.cannotRefresh || state?.agyAdcAuth || state?.chatAgySignedOut)
      ? current.expiredAt
      : undefined
  // agy started with AGY_ADC_AUTH signs in with gcloud; the Google logins below wait unused.
  const adc = state?.agyAdcAuth === true
  const expiredTag = t('accounts.antigravity.expired', 'Expired')
  const expiredOn = (at: number) =>
    t('accounts.antigravity.expiredOn', 'Expired {{date}}', {
      date: new Date(at).toLocaleDateString(locale)
    })
  const signInAgain = signIn ? (
    <Button
      size="xs"
      variant="outline"
      disabled={busy || signIn.signInDisabled}
      onClick={signIn.addAccount}
    >
      {t('accounts.antigravity.signInAgain', 'Sign in again')}
    </Button>
  ) : null
  const saveCurrent = (
    <Button size="xs" variant="ghost-muted" disabled={busy} onClick={() => run('AddCurrent')}>
      <Save />
      {t('accounts.antigravity.saveShort', 'Save')}
    </Button>
  )
  // An error about agy's current login sits on its card; one about a saved account, on that one.
  const errorOn = (accountId: string | null) =>
    error && state && error.accountId === accountId ? <ActionError message={error.message} /> : null
  const currentError = errorOn(null)
  const changed = Boolean(
    !unread && state?.selectedAccountId && state.activeAccountId !== state.selectedAccountId
  )
  const changedText =
    windowsHost && !state?.restoresSelectionAtLaunch
      ? t(
          'accounts.antigravity.windowsChanged',
          'The host default account changed. Select a saved account to apply it again.'
        )
      : t(
          'accounts.antigravity.changed',
          'The native account changed. Select a saved account again before launching agy.'
        )
  const changedNote = <span className="text-status-warning-text">{changedText}</span>
  // A running agy on another saved account wrote its login back; the next launch restores the selection.
  const launchesUse =
    state?.restoresSelectionAtLaunch &&
    state.activeAccountId &&
    state.selectedAccountId !== state.activeAccountId &&
    state.accounts.some((account) => account.id === state.selectedAccountId)
      ? state.selectedAccountId
      : null
  const usageError =
    usageEnabled && usage?.error ? <span className="text-destructive">{usage.error}</span> : null

  // Another account is added from the header once agy holds a login, as Claude and Codex add theirs;
  // an expired login offers Sign in again on its card instead.
  const addsAccount =
    Boolean(state?.currentAccount) && !signingIn && (currentExpiredAt === undefined || !signIn)
  // An error about the current login shows on its card when there is one, else above the cards.
  const currentCard = Boolean(
    state &&
    !signingIn &&
    (!state.currentAccount ||
      unread ||
      !state.activeAccountId ||
      state.accounts.some((account) => account.id === state.activeAccountId))
  )
  const cards: React.ReactNode[] = []
  if (adc) {
    cards.push(
      <AccountCard
        key="adc"
        title={t('accounts.antigravity.adcTitle', 'gcloud credentials')}
        tags={
          <AccountCardTag tone="runtime">
            {t('accounts.antigravity.environment', 'Environment')}
          </AccountCardTag>
        }
        detail={
          <span className="min-w-0">
            {/* Chats in Orca's own agy home (Gemini API key, Enterprise) launch without it. */}
            {state?.chatUsesAgy || state?.chatAgySignedOut
              ? t(
                  'accounts.antigravity.adcAuth',
                  'AGY_ADC_AUTH is set, so agy and chats use gcloud · unset it to use a Google account'
                )
              : t(
                  'accounts.antigravity.adcAuthTerminal',
                  'AGY_ADC_AUTH is set, so agy in the terminal uses gcloud · unset it to use a Google account'
                )}
          </span>
        }
      />
    )
  }
  if (error && state && error.accountId === null && !currentCard) {
    cards.push(
      <p key="error" className="text-xs">
        <ActionError message={error.message} />
      </p>
    )
  } else if (error && !state) {
    cards.push(
      <AccountCard
        key="error"
        title={t('accounts.antigravity.loadFailed', "Couldn't load agy accounts")}
        attention
        detail={<ActionError message={error.message} />}
        actions={
          <Button size="xs" variant="ghost-muted" disabled={busy} onClick={() => run('List')}>
            <RefreshCw />
            {t('accounts.antigravity.retry', 'Retry')}
          </Button>
        }
      />
    )
  } else if (!state) {
    cards.push(
      <AccountCardPlaceholder key="loading">
        {t('accounts.antigravity.loading', 'Loading accounts…')}
      </AccountCardPlaceholder>
    )
  }
  // A running sign-in takes the current login's place; its panel sits under the header.
  if (!signingIn && state && !state.currentAccount) {
    cards.push(
      <AccountCard
        key="signed-out"
        title={t('accounts.antigravity.notSignedIn', 'Not signed in')}
        detail={
          <DetailLines>
            {currentError ??
              signInAlert ??
              (signIn ? null : (
                <span>
                  {t('accounts.antigravity.runAgy', 'Run agy on this host to sign in')}
                  {' · '}
                  <a
                    className="text-foreground underline underline-offset-2"
                    href="https://antigravity.google/docs/cli/install/"
                    target="_blank"
                    onClick={openAppHttpLinkFromAnchor}
                    rel="noopener noreferrer"
                  >
                    {t('accounts.antigravity.signInHelp', 'Sign-in help')}
                  </a>
                </span>
              ))}
            {changed ? changedNote : null}
          </DetailLines>
        }
        actions={
          signIn ? (
            <Button size="xs" disabled={signIn.signInDisabled} onClick={signIn.start}>
              {t('accounts.antigravity.signInGoogle', 'Sign in with Google')}
            </Button>
          ) : undefined
        }
      />
    )
  } else if (!signingIn && unread) {
    cards.push(
      <AccountCard
        key="current"
        title={t('accounts.antigravity.signedInUnread', 'agy is signed in')}
        detail={
          currentError ?? (
            <span className="min-w-0">
              {t(
                'accounts.antigravity.unreadDetail',
                'Show the account to see which one. macOS may ask you to allow keychain access.'
              )}
            </span>
          )
        }
        actions={
          <Button
            size="xs"
            variant="ghost-muted"
            disabled={busy}
            onClick={() => run('ReadCurrent')}
          >
            <Eye />
            {t('accounts.antigravity.showAccount', 'Show account')}
          </Button>
        }
      />
    )
  } else if (!signingIn && state?.currentAccount && !state.activeAccountId) {
    const { email, identityKnown } = state.currentAccount
    const expiredAt = currentExpiredAt
    const expired = expiredAt !== undefined
    cards.push(
      <AccountCard
        key="current"
        title={
          email ??
          (expired
            ? t('accounts.antigravity.googleLogin', 'Google login')
            : t('accounts.antigravity.currentLogin', 'Current agy login'))
        }
        active={!adc && !expired}
        attention={expired ? expiredTag : undefined}
        detail={
          currentError ??
          (!expired ? usageError : null) ??
          (expiredAt !== undefined ? (
            <DetailLines>
              {signInAlert}
              <span className="truncate">
                {adc
                  ? t('accounts.antigravity.expiredUnused', 'Expired {{date}} · not saved', {
                      date: new Date(expiredAt).toLocaleDateString(locale)
                    })
                  : expiredOn(expiredAt)}
              </span>
            </DetailLines>
          ) : changed ? (
            changedNote
          ) : (
            <span className="truncate">
              {email
                ? t('accounts.antigravity.currentNotSaved', 'Current agy login · not saved')
                : t(
                    'accounts.antigravity.noEmailNotSaved',
                    "agy didn't report an email · not saved"
                  )}
            </span>
          ))
        }
        actions={
          expired ? (
            <>
              {identityKnown ? saveCurrent : null}
              {signInAgain}
            </>
          ) : (
            <>
              {renderUsageButton(usage)}
              {saveCurrent}
            </>
          )
        }
      />
    )
  }
  const savedAccounts = state?.accounts ?? []
  const savedAccountFallback = t('accounts.antigravity.saved', 'Saved Google account')
  if (savedAccounts.length > 0) {
    cards.push(
      <SavedAccountList
        key="saved-accounts"
        accounts={savedAccounts}
        t={t}
        reorder={
          reorder && {
            move: reorder,
            saving: busy || signIn?.signingIn,
            label: (account) => getOptionalEmailAccountPrimaryLabel(account, savedAccountFallback)
          }
        }
        getSearchText={(account) =>
          [account.displayName, account.email, account.subject, savedAccountFallback]
            .filter(Boolean)
            .join(' ')
        }
        renderAccount={(account, orderHandle) => {
          const active = state?.activeAccountId === account.id
          const reading = usageEnabled
            ? agyUsage.describeSavedAntigravityUsage(account.usage, active, t)
            : null
          const expiredAt = active ? currentExpiredAt : undefined
          const expired = expiredAt !== undefined
          const note =
            expiredAt !== undefined
              ? expiredOn(expiredAt)
              : account.id === launchesUse
                ? t('accounts.antigravity.launchesUse', 'New agy launches use this account')
                : launchesUse && active
                  ? t('accounts.antigravity.loginNow', "agy's login right now")
                  : null
          const cardError = errorOn(account.id) ?? (active ? currentError : null)
          const title = getOptionalEmailAccountPrimaryLabel(account, savedAccountFallback)
          const namedEmail = account.email && title !== account.email ? account.email : null
          const subtitle = joinAccountDetails([namedEmail, note])
          const renameButton = onRename ? (
            <AccountRenameButton
              t={t}
              disabled={busy}
              pending={renamingAccountIds?.has(account.id) === true}
              onRename={() => onRename(account)}
            />
          ) : null
          const secondaryAction = expired ? (
            signInAgain
          ) : active ? (
            renderUsageButton(usage ?? account.usage)
          ) : (
            <AccountRowActionButton
              icon={<Trash2 className="size-3.5" />}
              label={t('accounts.antigravity.remove', 'Remove')}
              disabled={busy}
              destructive
              onClick={(event) => {
                event.stopPropagation()
                run('Remove', account.id)
              }}
            />
          )
          // Inlined from AntigravitySavedAccountCard, which has no slot for the usage reading and button.
          return (
            <AccountCard
              key={account.id}
              orderHandle={orderHandle}
              title={title}
              active={active && !adc && !expired}
              attention={expired ? expiredTag : undefined}
              detail={
                cardError ||
                (expired && signInAlert) ||
                (active && usageError) ||
                subtitle ||
                reading ? (
                  <DetailLines>
                    {cardError ?? (expired ? signInAlert : active ? usageError : null)}
                    {subtitle ? (
                      <span className="truncate" title={subtitle}>
                        {subtitle}
                      </span>
                    ) : null}
                    {reading ? <span>{reading}</span> : null}
                  </DetailLines>
                ) : undefined
              }
              onSelect={() => run('Select', account.id)}
              selectDisabled={busy}
              actions={
                renameButton || secondaryAction ? (
                  <>
                    {renameButton}
                    {secondaryAction}
                  </>
                ) : null
              }
            />
          )
        }}
      />
    )
  }
  return (
    <div data-settings-row="" className="space-y-3 py-3">
      <AntigravityAccountSignIn
        addsAccount={addsAccount}
        busy={busy}
        signIn={signIn}
        signInAlert={signInAlert}
      />
      {cards.length > 0 ? <div className="space-y-2">{cards}</div> : null}
    </div>
  )
}

/** Detail lines that each start on their own line once they don't fit side by side. */
function DetailLines({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">{children}</span>
}

function ActionError({ message }: { message: string }): React.JSX.Element {
  return (
    <span role="alert" className="flex min-w-0 items-center gap-1.5 text-destructive">
      <AlertCircle className="size-3 shrink-0" />
      {message}
    </span>
  )
}
