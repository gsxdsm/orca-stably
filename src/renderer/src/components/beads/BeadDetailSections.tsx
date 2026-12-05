import React, { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Loader2, Plus, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import type { BeadDetail, BeadsUpdateInput } from '../../../../shared/beads/beads-types'
import {
  formatBeadPriorityCode,
  formatBeadRelativeTime,
  formatBeadStatusLabel
} from '../../../../shared/beads/beads-display'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { isMacPlatform, isPrimarySubmitModifier, runWithFinally } from './beads-presentation'
import { BeadDependenciesSection } from './BeadDependenciesSection'

type BeadDetailSectionsProps = {
  bead: BeadDetail
  editingBody: boolean
  onFinishEditBody: () => void
  onSelectBead: (id: string) => void
  onUpdate: (input: BeadsUpdateInput) => Promise<BeadDetail>
  onAddComment: (id: string, text: string) => Promise<void>
  onAddBlocker: (issueId: string, dependsOnId: string) => Promise<void>
  onRemoveBlocker: (issueId: string, dependsOnId: string) => Promise<void>
}

export function BeadDetailSections({
  bead,
  editingBody,
  onFinishEditBody,
  onSelectBead,
  onUpdate,
  onAddComment,
  onAddBlocker,
  onRemoveBlocker
}: BeadDetailSectionsProps): React.JSX.Element {
  const t = useTranslate()
  const [descriptionDraft, setDescriptionDraft] = useState(bead.description)
  const [notesDraft, setNotesDraft] = useState(bead.notes)
  const [newLabel, setNewLabel] = useState('')
  const [savingBody, setSavingBody] = useState(false)

  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)

  useEffect(() => {
    setDescriptionDraft(bead.description)
    setNotesDraft(bead.notes)
    setNewLabel('')
    setCommentText('')
    setHistoryOpen(false)
  }, [bead.id, bead.description, bead.notes])

  const history = bead.history ?? []

  const handleSaveBody = async (): Promise<void> => {
    setSavingBody(true)
    await runWithFinally(
      async () => {
        try {
          await onUpdate({ id: bead.id, description: descriptionDraft, notes: notesDraft })
          toast.success(t('beads.sections.savedChanges', 'Saved changes'))
          onFinishEditBody()
        } catch (error) {
          toast.error(
            readIpcErrorDetail(error) ??
              t('beads.sections.saveChangesFailed', 'Failed to save changes.')
          )
        }
      },
      () => setSavingBody(false)
    )
  }

  const handleAddLabel = async (): Promise<void> => {
    const trimmed = newLabel.trim()
    if (!trimmed) {
      return
    }
    try {
      await onUpdate({ id: bead.id, addLabels: [trimmed] })
      setNewLabel('')
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ?? t('beads.sections.addLabelFailed', 'Failed to add label.')
      )
    }
  }

  const handleRemoveLabel = async (label: string): Promise<void> => {
    try {
      await onUpdate({ id: bead.id, removeLabels: [label] })
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ??
          t('beads.sections.removeLabelFailed', 'Failed to remove label.')
      )
    }
  }

  const handleCommentSubmit = async (): Promise<void> => {
    const trimmed = commentText.trim()
    if (!trimmed || submittingComment) {
      return
    }
    setSubmittingComment(true)
    await runWithFinally(
      async () => {
        try {
          await onAddComment(bead.id, trimmed)
          setCommentText('')
        } catch (error) {
          toast.error(
            readIpcErrorDetail(error) ??
              t('beads.sections.postCommentFailed', 'Failed to post comment.')
          )
        }
      },
      () => setSubmittingComment(false)
    )
  }

  const submitHint = isMacPlatform()
    ? t('beads.sections.submitHintMac', '⌘Enter to post')
    : t('beads.sections.submitHintOther', 'Ctrl+Enter to post')

  return (
    <div className="space-y-6 px-5 py-4">
      <section className="space-y-2">
        <h3 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('beads.sections.labels', 'Labels')}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {bead.labels.length === 0 && !editingBody ? (
            <span className="text-xs text-muted-foreground">
              {t('beads.sections.noLabels', 'No labels')}
            </span>
          ) : null}
          {bead.labels.map((label) => (
            <Badge key={label} variant="secondary" className="gap-1 px-2 py-0.5 text-2xs">
              <span>{label}</span>
              <button
                type="button"
                aria-label={t('beads.sections.removeLabelAria', 'Remove label {{label}}', {
                  label
                })}
                onClick={() => void handleRemoveLabel(label)}
                className="rounded hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void handleAddLabel()
            }}
            className="inline-flex items-center gap-1"
          >
            <Input
              value={newLabel}
              onChange={(event) => setNewLabel(event.target.value)}
              placeholder={t('beads.sections.addLabelPlaceholder', 'Add label…')}
              aria-label={t('beads.sections.addLabelAria', 'Add label')}
              className="h-6 w-28 px-2 text-2xs"
            />
            {newLabel.trim() ? (
              <Button
                type="submit"
                variant="ghost"
                size="icon-xs"
                aria-label={t('beads.sections.confirmLabelAria', 'Confirm label')}
              >
                <Plus className="size-3" />
              </Button>
            ) : null}
          </form>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('beads.sections.descriptionAndNotes', 'Description & Notes')}
        </h3>
        {editingBody ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="bead-description-edit"
                className="text-xs font-medium text-foreground"
              >
                {t('beads.sections.description', 'Description')}
              </label>
              <Textarea
                id="bead-description-edit"
                value={descriptionDraft}
                onChange={(event) => setDescriptionDraft(event.target.value)}
                rows={4}
                placeholder={t(
                  'beads.sections.descriptionPlaceholder',
                  'Describe the issue or work item…'
                )}
                className="text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="bead-notes-edit" className="text-xs font-medium text-foreground">
                {t('beads.sections.notes', 'Notes')}
              </label>
              <Textarea
                id="bead-notes-edit"
                value={notesDraft}
                onChange={(event) => setNotesDraft(event.target.value)}
                rows={3}
                placeholder={t(
                  'beads.sections.notesPlaceholder',
                  'Additional implementation notes…'
                )}
                className="text-xs"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                disabled={savingBody}
                onClick={() => {
                  setDescriptionDraft(bead.description)
                  setNotesDraft(bead.notes)
                  onFinishEditBody()
                }}
              >
                {t('beads.common.cancel', 'Cancel')}
              </Button>
              <Button
                type="button"
                size="xs"
                disabled={savingBody}
                onClick={() => void handleSaveBody()}
              >
                {savingBody ? <Loader2 className="size-3 animate-spin" /> : null}
                {t('beads.sections.save', 'Save')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-[13px] leading-relaxed">
            {bead.description ? (
              <p className="whitespace-pre-wrap text-foreground">{bead.description}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('beads.sections.noDescription', 'No description.')}
              </p>
            )}
            {bead.notes ? (
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <div className="mb-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('beads.sections.notes', 'Notes')}
                </div>
                <p className="whitespace-pre-wrap text-xs text-foreground">{bead.notes}</p>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <BeadDependenciesSection
        bead={bead}
        onSelectBead={onSelectBead}
        onAddBlocker={onAddBlocker}
        onRemoveBlocker={onRemoveBlocker}
      />

      <section className="space-y-3 border-t border-border pt-4">
        <h3 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('beads.sections.commentsHeading', 'Comments ({{count}})', {
            count: bead.comments.length
          })}
        </h3>
        {bead.comments.length > 0 ? (
          <div className="space-y-2.5">
            {bead.comments.map((comment) => (
              <div
                key={comment.id}
                className="rounded-md border border-border bg-card px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
                  <span className="font-medium text-foreground">{comment.author}</span>
                  <span className="tabular-nums">{formatBeadRelativeTime(comment.createdAt)}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground">
                  {comment.text}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t('beads.sections.noComments', 'No comments yet.')}
          </p>
        )}

        <div className="space-y-2">
          <Textarea
            value={commentText}
            disabled={submittingComment}
            onChange={(event) => setCommentText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && isPrimarySubmitModifier(event)) {
                event.preventDefault()
                void handleCommentSubmit()
              }
            }}
            rows={2}
            placeholder={t('beads.sections.writeCommentPlaceholder', 'Write a comment…')}
            aria-label={t('beads.sections.writeCommentAria', 'Write a comment')}
            className="text-xs"
          />
          <div className="flex items-center justify-between">
            <span className="text-2xs text-muted-foreground">{submitHint}</span>
            <Button
              type="button"
              size="xs"
              disabled={!commentText.trim() || submittingComment}
              onClick={() => void handleCommentSubmit()}
            >
              {submittingComment ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Send className="size-3" />
              )}
              {t('beads.sections.commentButton', 'Comment')}
            </Button>
          </div>
        </div>
      </section>

      <section className="border-t border-border pt-4">
        <button
          type="button"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((open) => !open)}
          className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
        >
          {historyOpen ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" />
          )}
          <span>
            {t('beads.sections.historyHeading', 'History ({{count}})', { count: history.length })}
          </span>
        </button>
        {historyOpen ? (
          <div className="mt-3 space-y-2">
            {history.length === 0 ? (
              <p className="pl-5 text-xs text-muted-foreground">
                {t('beads.sections.noHistory', 'No version history recorded.')}
              </p>
            ) : (
              history.map((entry) => (
                <div
                  key={`${entry.commitHash}-${entry.commitDate}`}
                  className="ml-5 rounded-md border border-border/80 bg-muted/20 px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted-foreground">
                    <span className="font-medium text-foreground">{entry.committer}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono">{entry.commitHash.slice(0, 7)}</span>
                      <span className="tabular-nums">
                        {formatBeadRelativeTime(entry.commitDate)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-2xs">
                    <Badge variant="outline" className="h-4 px-1.5 text-3xs">
                      {formatBeadStatusLabel(entry.status)}
                    </Badge>
                    <Badge variant="outline" className="h-4 px-1.5 font-mono text-3xs">
                      {formatBeadPriorityCode(entry.priority)}
                    </Badge>
                    {entry.assignee ? (
                      <span className="text-muted-foreground">@{entry.assignee}</span>
                    ) : null}
                  </div>
                  <div className="mt-1 truncate text-xs text-foreground">{entry.title}</div>
                </div>
              ))
            )}
          </div>
        ) : null}
      </section>
    </div>
  )
}
