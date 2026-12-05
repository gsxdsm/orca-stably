import React, { useState } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Play,
  RotateCcw,
  Terminal,
  Undo2,
  User
} from 'lucide-react'
import { toast } from 'sonner'
import {
  BEAD_PRIORITIES,
  BEAD_STATUSES,
  BEAD_TYPES,
  type BeadDetail,
  type BeadsUpdateInput
} from '../../../../shared/beads/beads-types'
import {
  BEAD_PRIORITY_META,
  BEAD_STATUS_LABELS,
  BEAD_TYPE_LABELS,
  formatBeadRelativeTime,
  isBeadStatus,
  normalizeBeadPriority
} from '../../../../shared/beads/beads-display'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'

type BeadDetailHeaderProps = {
  bead: BeadDetail
  editingBody: boolean
  busy: boolean
  onToggleEditBody: () => void
  onUpdate: (input: BeadsUpdateInput) => Promise<BeadDetail>
  onOpenCloseDialog: () => void
  onReopen: () => Promise<void>
}

export function BeadDetailHeader(props: BeadDetailHeaderProps): React.JSX.Element {
  return (
    <BeadDetailHeaderInner
      key={`${props.bead.id}:${props.bead.title}:${props.bead.assignee ?? ''}`}
      {...props}
    />
  )
}

function BeadDetailHeaderInner({
  bead,
  editingBody,
  busy,
  onToggleEditBody,
  onUpdate,
  onOpenCloseDialog,
  onReopen
}: BeadDetailHeaderProps): React.JSX.Element {
  const t = useTranslate()
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(bead.title)
  const [assigneeDraft, setAssigneeDraft] = useState(bead.assignee ?? '')
  const [copiedId, setCopiedId] = useState(false)

  const commitTitle = async (): Promise<void> => {
    const trimmed = titleDraft.trim()
    setEditingTitle(false)
    if (!trimmed || trimmed === bead.title) {
      setTitleDraft(bead.title)
      return
    }
    try {
      await onUpdate({ id: bead.id, title: trimmed })
    } catch (error) {
      setTitleDraft(bead.title)
      toast.error(
        readIpcErrorDetail(error) ?? t('beads.detail.updateTitleFailed', 'Failed to update title.')
      )
    }
  }

  const commitAssignee = async (): Promise<void> => {
    const trimmed = assigneeDraft.trim()
    const current = bead.assignee ?? ''
    if (trimmed === current) {
      return
    }
    try {
      await onUpdate({ id: bead.id, assignee: trimmed })
    } catch (error) {
      setAssigneeDraft(current)
      toast.error(
        readIpcErrorDetail(error) ??
          t('beads.detail.updateAssigneeFailed', 'Failed to update assignee.')
      )
    }
  }

  const handleStatusSelect = async (next: string): Promise<void> => {
    if (next === 'closed') {
      onOpenCloseDialog()
      return
    }
    if (!isBeadStatus(next)) {
      return
    }
    try {
      await onUpdate({ id: bead.id, status: next })
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ??
          t('beads.detail.updateStatusFailed', 'Failed to update status.')
      )
    }
  }

  const handlePrioritySelect = async (next: string): Promise<void> => {
    try {
      await onUpdate({ id: bead.id, priority: normalizeBeadPriority(next) })
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ??
          t('beads.detail.updatePriorityFailed', 'Failed to update priority.')
      )
    }
  }

  const handleTypeSelect = async (next: string): Promise<void> => {
    try {
      await onUpdate({ id: bead.id, type: next })
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ?? t('beads.detail.updateTypeFailed', 'Failed to update type.')
      )
    }
  }

  const handleCopyId = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(bead.id)
      setCopiedId(true)
      window.setTimeout(() => setCopiedId(false), 1500)
    } catch {
      toast.error(t('beads.detail.copyIdFailed', 'Failed to copy ID.'))
    }
  }

  const handleCopyCli = async (): Promise<void> => {
    const command = `bd show ${bead.id}`
    try {
      await navigator.clipboard.writeText(command)
      toast.success(t('beads.detail.copiedCli', 'Copied: {{command}}', { command }))
    } catch {
      toast.error(t('beads.detail.copyCliFailed', 'Failed to copy CLI command.'))
    }
  }

  const isClosed = bead.status === 'closed'
  const isInProgress = bead.status === 'in_progress'

  return (
    <div className="space-y-3 border-b border-border px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 font-mono text-xs text-foreground transition-colors hover:bg-accent"
              >
                <span>{bead.id}</span>
                {copiedId ? (
                  <Check className="size-3 text-muted-foreground" />
                ) : (
                  <Copy className="size-3 text-muted-foreground" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {t('beads.detail.copyIdTooltip', 'Copy bead ID')}
            </TooltipContent>
          </Tooltip>
          <span className="text-2xs text-muted-foreground">
            {t('beads.detail.updatedAt', 'Updated {{time}}', {
              time: formatBeadRelativeTime(bead.updatedAt)
            })}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isClosed && !isInProgress ? (
            <Button
              type="button"
              size="xs"
              disabled={busy}
              onClick={() => void handleStatusSelect('in_progress')}
            >
              <Play className="size-3" />
              {t('beads.detail.start', 'Start')}
            </Button>
          ) : null}
          {isInProgress ? (
            <Button
              type="button"
              variant="secondary"
              size="xs"
              disabled={busy}
              onClick={() => void handleStatusSelect('open')}
            >
              <Undo2 className="size-3" />
              {t('beads.detail.moveToOpen', 'Move to Open')}
            </Button>
          ) : null}
          {!isClosed ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={onOpenCloseDialog}
            >
              <CheckCircle2 className="size-3" />
              {t('beads.detail.close', 'Close')}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => void onReopen()}
            >
              <RotateCcw className="size-3" />
              {t('beads.detail.reopen', 'Reopen')}
            </Button>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('beads.detail.copyCliAria', 'Copy CLI command')}
                onClick={() => void handleCopyCli()}
              >
                <Terminal className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={4}>
              {t('beads.detail.copyCliTooltip', 'Copy bd show command')}
            </TooltipContent>
          </Tooltip>
          <Button
            type="button"
            variant={editingBody ? 'secondary' : 'ghost'}
            size="xs"
            onClick={onToggleEditBody}
          >
            <Pencil className="size-3" />
            {editingBody ? t('beads.detail.editing', 'Editing') : t('beads.detail.edit', 'Edit')}
          </Button>
        </div>
      </div>

      <div>
        {editingTitle ? (
          <Input
            autoFocus
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={() => void commitTitle()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void commitTitle()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                setTitleDraft(bead.title)
                setEditingTitle(false)
              }
            }}
            variant="name"
            className="h-8"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingTitle(true)}
            className="w-full rounded-md px-1 py-0.5 text-left text-[15px] font-semibold tracking-tight text-foreground transition-colors hover:bg-accent"
          >
            {bead.title}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={bead.status}
          disabled={busy}
          onValueChange={(v) => void handleStatusSelect(v)}
        >
          <SelectTrigger size="xs" className="w-auto min-w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BEAD_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {BEAD_STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={String(bead.priority)}
          disabled={busy}
          onValueChange={(v) => void handlePrioritySelect(v)}
        >
          <SelectTrigger size="xs" className="w-auto min-w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BEAD_PRIORITIES.map((priority) => (
              <SelectItem key={priority} value={String(priority)}>
                {BEAD_PRIORITY_META[priority].fullLabel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={bead.issueType}
          disabled={busy}
          onValueChange={(v) => void handleTypeSelect(v)}
        >
          <SelectTrigger size="xs" className="w-auto min-w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BEAD_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {BEAD_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative flex items-center">
          <User className="pointer-events-none absolute left-2.5 size-3 text-muted-foreground" />
          <Input
            value={assigneeDraft}
            disabled={busy}
            onChange={(event) => setAssigneeDraft(event.target.value)}
            onBlur={() => void commitAssignee()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void commitAssignee()
              } else if (event.key === 'Escape') {
                setAssigneeDraft(bead.assignee ?? '')
              }
            }}
            placeholder={t('beads.detail.unassigned', 'Unassigned')}
            aria-label={t('beads.detail.assigneeAria', 'Assignee')}
            density="compact"
            inset="leadingIcon"
            className="w-36"
          />
        </div>
      </div>

      {bead.closeReason ? (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {t('beads.detail.closeReasonLabel', 'Close reason:')}
          </span>{' '}
          {bead.closeReason}
        </div>
      ) : null}
    </div>
  )
}
