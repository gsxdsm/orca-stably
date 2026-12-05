import React, { useEffect, useState } from 'react'
import { CircleDot, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { BeadDetail, BeadsUpdateInput } from '../../../../shared/beads/beads-types'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { BeadDetailHeader } from './BeadDetailHeader'
import { BeadDetailSections } from './BeadDetailSections'
import { BeadsErrorBanner } from './BeadsEmptyStates'

type BeadDetailPaneProps = {
  bead: BeadDetail | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onSelectBead: (id: string) => void
  onUpdate: (input: BeadsUpdateInput) => Promise<BeadDetail>
  onCloseBead: (id: string, reason?: string) => Promise<BeadDetail>
  onReopenBead: (id: string, reason?: string) => Promise<BeadDetail>
  onAddComment: (id: string, text: string) => Promise<void>
  onAddBlocker: (issueId: string, dependsOnId: string) => Promise<void>
  onRemoveBlocker: (issueId: string, dependsOnId: string) => Promise<void>
}

export function BeadDetailPane({
  bead,
  loading,
  error,
  onRetry,
  onSelectBead,
  onUpdate,
  onCloseBead,
  onReopenBead,
  onAddComment,
  onAddBlocker,
  onRemoveBlocker
}: BeadDetailPaneProps): React.JSX.Element {
  const [editingBody, setEditingBody] = useState(false)
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [closeReason, setCloseReason] = useState('')
  const [actionBusy, setActionBusy] = useState(false)

  useEffect(() => {
    setEditingBody(false)
    setCloseDialogOpen(false)
    setCloseReason('')
  }, [bead?.id])

  if (error && !bead) {
    return (
      <div className="flex flex-1 flex-col p-5">
        <BeadsErrorBanner message={error} onRetry={onRetry} />
      </div>
    )
  }

  if (loading && !bead) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Loading bead…
      </div>
    )
  }

  if (!bead) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-muted-foreground">
        <CircleDot className="size-6 opacity-40" />
        <p className="mt-2 text-xs">Select a bead to view details</p>
      </div>
    )
  }

  const handleConfirmClose = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setActionBusy(true)
    try {
      await onCloseBead(bead.id, closeReason.trim() || undefined)
      setCloseDialogOpen(false)
      setCloseReason('')
    } catch (err) {
      toast.error(readIpcErrorDetail(err) ?? 'Failed to close bead.')
    } finally {
      setActionBusy(false)
    }
  }

  const handleReopen = async (): Promise<void> => {
    setActionBusy(true)
    try {
      await onReopenBead(bead.id)
    } catch (err) {
      toast.error(readIpcErrorDetail(err) ?? 'Failed to reopen bead.')
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {error ? (
        <div className="px-5 pt-3">
          <BeadsErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}
      <BeadDetailHeader
        bead={bead}
        editingBody={editingBody}
        busy={actionBusy}
        onToggleEditBody={() => setEditingBody((open) => !open)}
        onUpdate={onUpdate}
        onOpenCloseDialog={() => setCloseDialogOpen(true)}
        onReopen={handleReopen}
      />
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
        <BeadDetailSections
          bead={bead}
          editingBody={editingBody}
          onFinishEditBody={() => setEditingBody(false)}
          onSelectBead={onSelectBead}
          onUpdate={onUpdate}
          onAddComment={onAddComment}
          onAddBlocker={onAddBlocker}
          onRemoveBlocker={onRemoveBlocker}
        />
      </div>

      <Dialog
        open={closeDialogOpen}
        onOpenChange={(open) => !actionBusy && setCloseDialogOpen(open)}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(e) => void handleConfirmClose(e)}>
            <DialogHeader>
              <DialogTitle>Close {bead.id}</DialogTitle>
              <DialogDescription>
                Optionally add a short resolution reason before closing this bead.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                autoFocus
                value={closeReason}
                disabled={actionBusy}
                onChange={(event) => setCloseReason(event.target.value)}
                placeholder="Reason (optional)"
                aria-label="Close reason"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={actionBusy}
                onClick={() => setCloseDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={actionBusy}>
                {actionBusy ? <Loader2 className="size-4 animate-spin" /> : null}
                Close bead
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
