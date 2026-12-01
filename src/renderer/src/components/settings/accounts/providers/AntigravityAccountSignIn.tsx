import { UserPlus } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../../ui/button'
import { Label } from '../../../ui/label'
import { AntigravityChatSignInFlowPanel } from '../../../provider-accounts/AntigravityChatSignInFlowPanel'
import type { AntigravityChatSignInControls } from '../../../provider-accounts/use-antigravity-chat-sign-in'

export function AntigravityAccountSignIn({
  addsAccount,
  busy,
  signIn,
  signInAlert
}: {
  addsAccount: boolean
  busy: boolean
  signIn?: AntigravityChatSignInControls
  signInAlert: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <Label>{t('auto.components.settings.AccountsPane.94d351af4a', 'Accounts')}</Label>
          {addsAccount ? (
            <p className="text-xs text-muted-foreground">
              {signIn
                ? (signInAlert ??
                  t(
                    'accounts.antigravity.addAccountInApp',
                    'Sign in to another Google account. Both stay saved here to switch between.'
                  ))
                : t(
                    'accounts.antigravity.addAccountHelp',
                    'To add an account, run /logout in agy, sign in again, then Save it here.'
                  )}
            </p>
          ) : null}
        </div>
        {addsAccount && signIn ? (
          <Button
            size="xs"
            variant="outline"
            disabled={busy || signIn.signInDisabled}
            onClick={signIn.addAccount}
          >
            <UserPlus />
            {t('accounts.antigravity.addAccount', 'Add account')}
          </Button>
        ) : null}
      </div>
      {signIn?.ownFlow ? (
        <AntigravityChatSignInFlowPanel
          signIn={signIn}
          title={
            <p className="text-sm font-medium">
              {t('accounts.antigravity.signInGoogle', 'Sign in with Google')}
            </p>
          }
        />
      ) : null}
    </>
  )
}
