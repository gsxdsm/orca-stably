import React, { useMemo, useRef } from 'react'
import { X } from 'lucide-react'
import {
  BEAD_PRIORITIES,
  BEAD_TABS,
  BEAD_TYPES,
  type BeadPriority,
  type BeadStatusSummary,
  type BeadTab
} from '../../../../shared/beads/beads-types'
import {
  BEAD_PRIORITY_META,
  BEAD_TAB_LABELS,
  BEAD_TYPE_LABELS
} from '../../../../shared/beads/beads-display'
import {
  RailPageFilterButton,
  RailPageToolbar,
  RailPageViews,
  type RailPageViewItem
} from '@/components/rail-page/RailPageToolbar'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { useTranslate } from '@/i18n/use-translate'
import { getBeadTabCount } from './beads-presentation'

type BeadsToolbarProps = {
  activeTab: BeadTab
  onTabChange: (tab: BeadTab) => void
  summary: BeadStatusSummary | null | undefined
  searchQuery: string
  onSearchChange: (value: string) => void
  priorityFilter: BeadPriority | 'all'
  onPriorityFilterChange: (value: BeadPriority | 'all') => void
  typeFilter: string
  onTypeFilterChange: (value: string) => void
  disabled?: boolean
}

export function BeadsToolbar({
  activeTab,
  onTabChange,
  summary,
  searchQuery,
  onSearchChange,
  priorityFilter,
  onPriorityFilterChange,
  typeFilter,
  onTypeFilterChange,
  disabled = false
}: BeadsToolbarProps): React.JSX.Element {
  const t = useTranslate()
  const searchInputRef = useRef<HTMLInputElement>(null)

  const viewItems = useMemo<RailPageViewItem<BeadTab>[]>(
    () =>
      BEAD_TABS.map((tab) => ({
        value: tab,
        label: BEAD_TAB_LABELS[tab],
        count: getBeadTabCount(summary, tab),
        disabled
      })),
    [disabled, summary]
  )

  const activeFilterCount = (priorityFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0)

  return (
    <RailPageToolbar
      fadeOverflow
      start={
        <RailPageViews
          label={t('beads.toolbar.statusFilterAria', 'Bead status filter')}
          items={viewItems}
          value={activeTab}
          onValueChange={onTabChange}
          hideCountsWhenNarrow
        />
      }
      end={
        <>
          <Popover>
            <PopoverTrigger asChild>
              <RailPageFilterButton activeCount={activeFilterCount} disabled={disabled} />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64">
              <div className="p-3">
                <div className="flex items-center justify-between">
                  <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('beads.toolbar.filterHeading', 'Filter beads')}
                  </span>
                  {activeFilterCount > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        onPriorityFilterChange('all')
                        onTypeFilterChange('all')
                      }}
                    >
                      {t('beads.toolbar.clear', 'Clear')}
                    </Button>
                  ) : null}
                </div>
                <div className="mt-2.5 space-y-3">
                  <div>
                    <div className="mb-1.5 text-2xs font-medium text-muted-foreground">
                      {t('beads.toolbar.priority', 'Priority')}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant={priorityFilter === 'all' ? 'secondary' : 'ghost'}
                        onClick={() => onPriorityFilterChange('all')}
                      >
                        {t('beads.toolbar.any', 'Any')}
                      </Button>
                      {BEAD_PRIORITIES.map((priority) => (
                        <Button
                          key={priority}
                          type="button"
                          size="xs"
                          variant={priorityFilter === priority ? 'secondary' : 'ghost'}
                          onClick={() => onPriorityFilterChange(priority)}
                        >
                          {BEAD_PRIORITY_META[priority].code}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <Separator />
                  <div>
                    <div className="mb-1.5 text-2xs font-medium text-muted-foreground">
                      {t('beads.toolbar.type', 'Type')}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        size="xs"
                        variant={typeFilter === 'all' ? 'secondary' : 'ghost'}
                        onClick={() => onTypeFilterChange('all')}
                      >
                        {t('beads.toolbar.any', 'Any')}
                      </Button>
                      {BEAD_TYPES.map((type) => (
                        <Button
                          key={type}
                          type="button"
                          size="xs"
                          variant={typeFilter === type ? 'secondary' : 'ghost'}
                          onClick={() => onTypeFilterChange(type)}
                        >
                          {BEAD_TYPE_LABELS[type]}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <RailPageSearch
            inputRef={searchInputRef}
            hasValue={searchQuery.length > 0}
            disabled={disabled}
            focusTarget="page"
          >
            <Input
              ref={searchInputRef}
              value={searchQuery}
              disabled={disabled}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={t('beads.toolbar.searchPlaceholder', 'Search beads…')}
              aria-label={t('beads.toolbar.searchAria', 'Search beads')}
              density="compact"
              adornment={searchQuery.length > 0 ? 'trailing' : 'shortcut'}
              className="w-44"
            />
            {searchQuery.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('beads.toolbar.clearSearchAria', 'Clear search')}
                onClick={() => onSearchChange('')}
                className="absolute right-1 top-1/2 -translate-y-1/2"
              >
                <X className="size-3" />
              </Button>
            ) : null}
          </RailPageSearch>
        </>
      }
    />
  )
}
