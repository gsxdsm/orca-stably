import React, { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  BEAD_PRIORITIES,
  BEAD_TYPES,
  type BeadDetail,
  type BeadPriority,
  type BeadsCreateInput,
  type BeadType
} from '../../../../shared/beads/beads-types'
import { BEAD_PRIORITY_META, BEAD_TYPE_LABELS } from '../../../../shared/beads/beads-display'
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
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { parseCsvTokens, runWithFinally } from './beads-presentation'

type CreateBeadDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (input: BeadsCreateInput) => Promise<BeadDetail>
}

export function CreateBeadDialog({
  open,
  onOpenChange,
  onCreate
}: CreateBeadDialogProps): React.JSX.Element {
  const t = useTranslate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<BeadType>('task')
  const [priority, setPriority] = useState<BeadPriority>(2)
  const [assignee, setAssignee] = useState('')
  const [labelsInput, setLabelsInput] = useState('')
  const [parent, setParent] = useState('')
  const [blocksInput, setBlocksInput] = useState('')
  const [blockedByInput, setBlockedByInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTitle('')
      setDescription('')
      setType('task')
      setPriority(2)
      setAssignee('')
      setLabelsInput('')
      setParent('')
      setBlocksInput('')
      setBlockedByInput('')
      setError(null)
    }
  }, [open])

  const canSubmit = title.trim().length > 0 && !submitting

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSubmit) {
      return
    }
    setSubmitting(true)
    setError(null)
    await runWithFinally(
      async () => {
        try {
          const labels = parseCsvTokens(labelsInput)
          const blocks = parseCsvTokens(blocksInput)
          const blockedBy = parseCsvTokens(blockedByInput)
          await onCreate({
            title: title.trim(),
            ...(description.trim() ? { description: description.trim() } : {}),
            type,
            priority,
            ...(assignee.trim() ? { assignee: assignee.trim() } : {}),
            ...(labels.length > 0 ? { labels } : {}),
            ...(parent.trim() ? { parent: parent.trim() } : {}),
            ...(blocks.length > 0 ? { blocks } : {}),
            ...(blockedBy.length > 0 ? { blockedBy } : {})
          })
          onOpenChange(false)
        } catch (err) {
          setError(
            readIpcErrorDetail(err) ??
              t('beads.createDialog.createFailed', 'Failed to create bead.')
          )
        }
      },
      () => setSubmitting(false)
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(e) => void handleSubmit(e)}>
          <DialogHeader>
            <DialogTitle>{t('beads.createDialog.title', 'New bead')}</DialogTitle>
            <DialogDescription>
              {t('beads.createDialog.description', 'Create a tracked issue in this repository.')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="create-bead-title">
                {t('beads.createDialog.titleLabel', 'Title')}
              </Label>
              <Input
                id="create-bead-title"
                autoFocus
                required
                value={title}
                disabled={submitting}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t('beads.createDialog.titlePlaceholder', 'Short, concrete summary')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-bead-description">
                {t('beads.createDialog.descriptionLabel', 'Description')}
              </Label>
              <Textarea
                id="create-bead-description"
                rows={3}
                value={description}
                disabled={submitting}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t(
                  'beads.createDialog.descriptionPlaceholder',
                  'Context, acceptance criteria, or notes (optional)'
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-bead-type">
                  {t('beads.createDialog.typeLabel', 'Type')}
                </Label>
                <Select
                  value={type}
                  disabled={submitting}
                  onValueChange={(value) => setType(value as BeadType)}
                >
                  <SelectTrigger id="create-bead-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BEAD_TYPES.map((option) => (
                      <SelectItem key={option} value={option}>
                        {BEAD_TYPE_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-bead-priority">
                  {t('beads.createDialog.priorityLabel', 'Priority')}
                </Label>
                <Select
                  value={String(priority)}
                  disabled={submitting}
                  onValueChange={(value) => setPriority(Number(value) as BeadPriority)}
                >
                  <SelectTrigger id="create-bead-priority" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BEAD_PRIORITIES.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {BEAD_PRIORITY_META[option].fullLabel}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-bead-assignee">
                  {t('beads.createDialog.assigneeLabel', 'Assignee')}
                </Label>
                <Input
                  id="create-bead-assignee"
                  value={assignee}
                  disabled={submitting}
                  onChange={(event) => setAssignee(event.target.value)}
                  placeholder={t('beads.createDialog.assigneePlaceholder', 'Optional')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-bead-labels">
                  {t('beads.createDialog.labelsLabel', 'Labels')}
                </Label>
                <Input
                  id="create-bead-labels"
                  value={labelsInput}
                  disabled={submitting}
                  onChange={(event) => setLabelsInput(event.target.value)}
                  placeholder={t('beads.createDialog.labelsPlaceholder', 'ui, cli, bugfix')}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="create-bead-parent">
                  {t('beads.createDialog.parentLabel', 'Parent ID')}
                </Label>
                <Input
                  id="create-bead-parent"
                  value={parent}
                  disabled={submitting}
                  onChange={(event) => setParent(event.target.value)}
                  placeholder={t('beads.createDialog.parentPlaceholder', 'orca-abc')}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-bead-blocks">
                  {t('beads.createDialog.blocksLabel', 'Blocks IDs')}
                </Label>
                <Input
                  id="create-bead-blocks"
                  value={blocksInput}
                  disabled={submitting}
                  onChange={(event) => setBlocksInput(event.target.value)}
                  placeholder={t('beads.createDialog.blocksPlaceholder', 'id-1, id-2')}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-bead-blocked-by">
                  {t('beads.createDialog.blockedByLabel', 'Blocked by IDs')}
                </Label>
                <Input
                  id="create-bead-blocked-by"
                  value={blockedByInput}
                  disabled={submitting}
                  onChange={(event) => setBlockedByInput(event.target.value)}
                  placeholder={t('beads.createDialog.blockedByPlaceholder', 'id-3, id-4')}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              {t('beads.common.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('beads.createDialog.submit', 'Create bead')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
