import React, { useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import type { BeadDependencyRef, BeadDetail } from '../../../../shared/beads/beads-types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { runWithFinally } from './beads-presentation'

function DependencyChip({
  dep,
  onSelect,
  onRemove
}: {
  dep: BeadDependencyRef
  onSelect: (id: string) => void
  onRemove?: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted/35 px-2 py-0.5 text-xs">
      <button
        type="button"
        onClick={() => onSelect(dep.id)}
        className="flex min-w-0 items-center gap-1.5 text-left transition-colors hover:text-foreground"
      >
        <span className="shrink-0 font-mono text-2xs font-medium text-foreground">{dep.id}</span>
        <span className="truncate text-muted-foreground">{dep.title}</span>
      </button>
      {onRemove ? (
        <button
          type="button"
          aria-label={t('beads.dependencies.removeBlockerAria', 'Remove blocker {{id}}', {
            id: dep.id
          })}
          onClick={() => onRemove(dep.id)}
          className="ml-0.5 rounded p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="size-3" />
        </button>
      ) : null}
    </span>
  )
}

type BeadDependenciesSectionProps = {
  bead: BeadDetail
  onSelectBead: (id: string) => void
  onAddBlocker: (issueId: string, dependsOnId: string) => Promise<void>
  onRemoveBlocker: (issueId: string, dependsOnId: string) => Promise<void>
}

export function BeadDependenciesSection(props: BeadDependenciesSectionProps): React.JSX.Element {
  return <BeadDependenciesSectionInner key={props.bead.id} {...props} />
}

function BeadDependenciesSectionInner({
  bead,
  onSelectBead,
  onAddBlocker,
  onRemoveBlocker
}: BeadDependenciesSectionProps): React.JSX.Element {
  const t = useTranslate()
  const [blockerInput, setBlockerInput] = useState('')
  const [addingBlocker, setAddingBlocker] = useState(false)

  const blockedBy = bead.dependencies.filter((dep) => dep.dependencyType === 'blocks')
  const blocks = bead.dependents.filter((dep) => dep.dependencyType === 'blocks')
  const children = bead.dependents.filter((dep) => dep.dependencyType === 'parent-child')

  const handleAddBlockerSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    const targetId = blockerInput.trim()
    if (!targetId) {
      return
    }
    setAddingBlocker(true)
    await runWithFinally(
      async () => {
        try {
          await onAddBlocker(bead.id, targetId)
          setBlockerInput('')
        } catch (error) {
          toast.error(
            readIpcErrorDetail(error) ??
              t('beads.dependencies.addBlockerFailed', 'Failed to add blocker {{id}}.', {
                id: targetId
              })
          )
        }
      },
      () => setAddingBlocker(false)
    )
  }

  const handleRemoveBlockerClick = async (dependsOnId: string): Promise<void> => {
    try {
      await onRemoveBlocker(bead.id, dependsOnId)
    } catch (error) {
      toast.error(
        readIpcErrorDetail(error) ??
          t('beads.dependencies.removeBlockerFailed', 'Failed to remove blocker {{id}}.', {
            id: dependsOnId
          })
      )
    }
  }

  return (
    <section className="space-y-3 border-t border-border pt-4">
      <h3 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
        {t('beads.dependencies.heading', 'Dependencies')}
      </h3>
      {bead.parent ? (
        <div className="flex items-center gap-2 text-xs">
          <span className="w-20 shrink-0 text-muted-foreground">
            {t('beads.dependencies.parent', 'Parent')}
          </span>
          <button
            type="button"
            onClick={() => onSelectBead(bead.parent!)}
            className="rounded-md border border-border bg-muted/35 px-2 py-0.5 font-mono text-2xs text-foreground transition-colors hover:bg-accent"
          >
            {bead.parent}
          </button>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <div className="text-xs text-muted-foreground">
          {t('beads.dependencies.blockedBy', 'Blocked by')}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {blockedBy.map((dep) => (
            <DependencyChip
              key={dep.id}
              dep={dep}
              onSelect={onSelectBead}
              onRemove={(id) => void handleRemoveBlockerClick(id)}
            />
          ))}
          <form onSubmit={(e) => void handleAddBlockerSubmit(e)} className="inline-flex gap-1">
            <Input
              value={blockerInput}
              disabled={addingBlocker}
              onChange={(event) => setBlockerInput(event.target.value)}
              placeholder={t('beads.dependencies.addBlockerPlaceholder', 'Add blocker ID…')}
              aria-label={t('beads.dependencies.addBlockerAria', 'Add blocker ID')}
              variant="code"
              density="compact"
              className="h-6 w-32"
            />
            {blockerInput.trim() ? (
              <Button type="submit" variant="outline" size="xs" disabled={addingBlocker}>
                {t('beads.dependencies.addButton', 'Add')}
              </Button>
            ) : null}
          </form>
        </div>
      </div>

      {blocks.length > 0 ? (
        <div className="space-y-1.5">
          <div className="text-xs text-muted-foreground">
            {t('beads.dependencies.blocks', 'Blocks')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {blocks.map((dep) => (
              <DependencyChip key={dep.id} dep={dep} onSelect={onSelectBead} />
            ))}
          </div>
        </div>
      ) : null}

      {children.length > 0 ? (
        <div className="space-y-1.5">
          <div className="text-xs text-muted-foreground">
            {t('beads.dependencies.children', 'Children')}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {children.map((dep) => (
              <DependencyChip key={dep.id} dep={dep} onSelect={onSelectBead} />
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}
