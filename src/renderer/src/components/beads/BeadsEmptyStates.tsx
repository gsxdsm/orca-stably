import React, { useState } from 'react'
import { AlertCircle, CircleDot, FolderGit2, Loader2, RefreshCw, Terminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { runWithFinally } from './beads-presentation'

export function BeadsErrorBanner({
  message,
  onRetry
}: {
  message: string
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
    >
      <div className="flex min-w-0 items-center gap-2">
        <AlertCircle className="size-4 shrink-0" />
        <span className="truncate">{message}</span>
      </div>
      <Button type="button" variant="outline" size="xs" onClick={onRetry} className="shrink-0">
        <RefreshCw className="size-3" />
        {t('beads.common.retry', 'Retry')}
      </Button>
    </div>
  )
}

export function BeadsMissingCliState({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
        <Terminal className="size-5" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">
        {t('beads.empty.missingCliTitle', 'bd CLI not found')}
      </h2>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
        {t(
          'beads.empty.missingCliBody',
          'Install the bd CLI from steveyegge/beads on this host to manage beads from Orca.'
        )}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-4">
        <RefreshCw className="size-3.5" />
        {t('beads.common.retry', 'Retry')}
      </Button>
    </div>
  )
}

export function BeadsNoReposState({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
        <FolderGit2 className="size-5" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">
        {t('beads.empty.noReposTitle', 'No repositories available')}
      </h2>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
        {t(
          'beads.empty.noReposBody',
          'Add a repository or folder workspace on this host to inspect and manage its beads.'
        )}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-4">
        <RefreshCw className="size-3.5" />
        {t('beads.common.refresh', 'Refresh')}
      </Button>
    </div>
  )
}

export function BeadsUninitializedState({
  repoName,
  onInitStealth
}: {
  repoName: string
  onInitStealth: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [initError, setInitError] = useState<string | null>(null)

  const handleConfirmInit = async (): Promise<void> => {
    setInitializing(true)
    setInitError(null)
    await runWithFinally(
      async () => {
        try {
          await onInitStealth()
          setConfirmOpen(false)
        } catch (error) {
          setInitError(
            readIpcErrorDetail(error) ?? t('beads.empty.initFailed', 'Failed to initialize beads.')
          )
        }
      },
      () => setInitializing(false)
    )
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
        <CircleDot className="size-5" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">
        {t('beads.empty.uninitializedTitle', 'Beads is not initialized in {{repoName}}', {
          repoName
        })}
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
        {t(
          'beads.empty.uninitializedBody',
          'Initialize local beads tracking in stealth mode to create issues, dependencies, and history without modifying tracked git files.'
        )}
      </p>
      <Button
        type="button"
        size="sm"
        onClick={() => {
          setInitError(null)
          setConfirmOpen(true)
        }}
        className="mt-4"
      >
        {t('beads.empty.initStealthButton', 'Initialize beads (stealth)')}
      </Button>

      <Dialog open={confirmOpen} onOpenChange={(open) => !initializing && setConfirmOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t('beads.empty.initDialogTitle', 'Initialize beads in {{repoName}}', { repoName })}
            </DialogTitle>
            <DialogDescription>
              {t(
                'beads.empty.initDialogDescription',
                'This runs bd init --stealth in the repository root. It stores the beads database locally and adds ignore rules to .git/info/exclude, keeping it invisible to git status and commits.'
              )}
            </DialogDescription>
          </DialogHeader>
          {initError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              {initError}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={initializing}
              onClick={() => setConfirmOpen(false)}
            >
              {t('beads.common.cancel', 'Cancel')}
            </Button>
            <Button type="button" disabled={initializing} onClick={() => void handleConfirmInit()}>
              {initializing ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('beads.empty.initDialogConfirm', 'Initialize (stealth)')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
