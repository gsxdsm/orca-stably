import React, { useEffect, useRef } from 'react'
import { GitBranch, Loader2, MessageSquare, Plus, User } from 'lucide-react'
import type { BeadSummary } from '../../../../shared/beads/beads-types'
import {
  formatBeadPriorityCode,
  formatBeadRelativeTime,
  formatBeadStatusLabel,
  formatBeadTypeLabel
} from '../../../../shared/beads/beads-display'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { getBeadPriorityBadgeClass, getBeadStatusDotClass } from './beads-presentation'

type BeadsListPaneProps = {
  items: readonly BeadSummary[]
  selectedBeadId: string | null
  loading: boolean
  hasSearchOrFilter: boolean
  onSelectBead: (id: string) => void
  onOpenCreate: () => void
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function BeadsListPane({
  items,
  selectedBeadId,
  loading,
  hasSearchOrFilter,
  onSelectBead,
  onOpenCreate
}: BeadsListPaneProps): React.JSX.Element {
  const t = useTranslate()
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isEditableElement(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      if (event.key === 'c') {
        event.preventDefault()
        onOpenCreate()
        return
      }
      if (items.length === 0) {
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const currentIndex = items.findIndex((item) => item.id === selectedBeadId)
        const nextIndex =
          event.key === 'ArrowDown'
            ? currentIndex < items.length - 1
              ? currentIndex + 1
              : 0
            : currentIndex > 0
              ? currentIndex - 1
              : items.length - 1
        const nextItem = items[nextIndex]
        if (nextItem) {
          onSelectBead(nextItem.id)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [items, onOpenCreate, onSelectBead, selectedBeadId])

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        {t('beads.list.loading', 'Loading beads…')}
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <p className="text-xs font-medium text-foreground">
          {hasSearchOrFilter
            ? t('beads.list.noMatchTitle', 'No beads match the current filters')
            : t('beads.list.emptyTitle', 'No beads in this view')}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {hasSearchOrFilter
            ? t('beads.list.noMatchBody', 'Adjust your search query or filters to see more beads.')
            : t('beads.list.emptyBody', 'Create a bead to start tracking work in this repository.')}
        </p>
        {!hasSearchOrFilter ? (
          <Button type="button" variant="outline" size="sm" onClick={onOpenCreate} className="mt-3">
            <Plus className="size-3.5" />
            {t('beads.header.newBead', 'New bead')}
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={t('beads.list.ariaLabel', 'Beads list')}
      className="scrollbar-sleek flex-1 overflow-y-auto divide-y divide-border/60"
    >
      {items.map((item) => {
        const selected = item.id === selectedBeadId
        const depTotal = item.dependencyCount + item.dependentCount
        return (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={selected}
            data-current={selected ? 'true' : undefined}
            onClick={() => onSelectBead(item.id)}
            className={cn(
              'flex w-full flex-col gap-1.5 px-3.5 py-2.5 text-left transition-colors outline-none',
              'hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring',
              selected ? 'bg-accent text-accent-foreground' : 'bg-transparent text-foreground'
            )}
          >
            <div className="flex items-start gap-2">
              <span
                title={formatBeadStatusLabel(item.status)}
                className={cn(
                  'mt-1.5 size-2 shrink-0 rounded-full',
                  getBeadStatusDotClass(item.status)
                )}
              />
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium leading-snug">
                {item.title}
              </span>
              <span className="shrink-0 font-mono text-2xs text-muted-foreground">{item.id}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pl-4">
              <Badge
                variant="outline"
                className={cn(
                  'h-4 px-1.5 py-0 font-mono text-3xs font-semibold',
                  getBeadPriorityBadgeClass(item.priority)
                )}
              >
                {formatBeadPriorityCode(item.priority)}
              </Badge>
              <Badge variant="referenceLabel" className="h-4 px-1.5">
                {formatBeadTypeLabel(item.issueType)}
              </Badge>
              {item.labels.slice(0, 3).map((label) => (
                <Badge
                  key={label}
                  variant="referenceLabel"
                  className="h-4 max-w-28 truncate px-1.5"
                >
                  {label}
                </Badge>
              ))}
              {item.labels.length > 3 ? (
                <span className="text-3xs text-muted-foreground">+{item.labels.length - 3}</span>
              ) : null}

              <span className="ml-auto flex shrink-0 items-center gap-2 text-2xs text-muted-foreground">
                {item.assignee ? (
                  <span className="inline-flex max-w-24 items-center gap-0.5 truncate">
                    <User className="size-3 shrink-0" />
                    <span className="truncate">{item.assignee}</span>
                  </span>
                ) : null}
                {depTotal > 0 ? (
                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                    <GitBranch className="size-3 shrink-0" />
                    {depTotal}
                  </span>
                ) : null}
                {item.commentCount > 0 ? (
                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                    <MessageSquare className="size-3 shrink-0" />
                    {item.commentCount}
                  </span>
                ) : null}
                <span className="tabular-nums">{formatBeadRelativeTime(item.updatedAt)}</span>
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
