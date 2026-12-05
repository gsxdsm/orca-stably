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
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'

export function BeadsErrorBanner({
  message,
  onRetry
}: {
  message: string
  onRetry: () => void
}): React.JSX.Element {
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
        Retry
      </Button>
    </div>
  )
}

export function BeadsMissingCliState({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
        <Terminal className="size-5" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">bd CLI not found</h2>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
        Install the <code className="font-mono text-foreground">bd</code> CLI from{' '}
        <code className="font-mono text-foreground">steveyegge/beads</code> on this host to manage
        beads from Orca.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-4">
        <RefreshCw className="size-3.5" />
        Retry
      </Button>
    </div>
  )
}

export function BeadsNoReposState({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
        <FolderGit2 className="size-5" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">No repositories available</h2>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">
        Add a repository or folder workspace on this host to inspect and manage its beads.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-4">
        <RefreshCw className="size-3.5" />
        Refresh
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
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [initError, setInitError] = useState<string | null>(null)

  const handleConfirmInit = async (): Promise<void> => {
    setInitializing(true)
    setInitError(null)
    try {
      await onInitStealth()
      setConfirmOpen(false)
    } catch (error) {
      setInitError(readIpcErrorDetail(error) ?? 'Failed to initialize beads.')
    } finally {
      setInitializing(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground">
        <CircleDot className="size-5" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">
        Beads is not initialized in {repoName}
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
        Initialize local beads tracking in stealth mode to create issues, dependencies, and history
        without modifying tracked git files.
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
        Initialize beads (stealth)
      </Button>

      <Dialog open={confirmOpen} onOpenChange={(open) => !initializing && setConfirmOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Initialize beads in {repoName}</DialogTitle>
            <DialogDescription>
              This runs <code className="font-mono text-foreground">bd init --stealth</code> in the
              repository root. It stores the beads database locally and adds ignore rules to{' '}
              <code className="font-mono text-foreground">.git/info/exclude</code>, keeping it
              invisible to git status and commits.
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
              Cancel
            </Button>
            <Button type="button" disabled={initializing} onClick={() => void handleConfirmInit()}>
              {initializing ? <Loader2 className="size-4 animate-spin" /> : null}
              Initialize (stealth)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
