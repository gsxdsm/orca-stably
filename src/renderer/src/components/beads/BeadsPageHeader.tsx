import React, { useMemo } from 'react'
import { FolderGit2, Plus } from 'lucide-react'
import type { BeadsRepoEntry, BeadsRepoStatus } from '../../../../shared/beads/beads-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { HostCombobox, type HostComboboxOption } from '@/components/host-picker/HostCombobox'
import { HostRowIcon } from '@/components/host-picker/host-row-icon'
import {
  RailPageHeader,
  RailPagePrimaryButton,
  RailPageRefreshButton
} from '@/components/rail-page/RailPageHeader'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { BeadsHostOption } from './beads-presentation'

type BeadsPageHeaderProps = {
  hostOptions: readonly BeadsHostOption[]
  selectedHostKey: string
  onHostChange: (hostKey: string) => void
  repos: readonly BeadsRepoEntry[]
  selectedRepoId: string | null
  onRepoChange: (repoId: string) => void
  repoStatus: BeadsRepoStatus | null
  busy: boolean
  canCreate: boolean
  onRefresh: () => void
  onOpenCreate: () => void
  onClose: () => void
}

export function BeadsPageHeader({
  hostOptions,
  selectedHostKey,
  onHostChange,
  repos,
  selectedRepoId,
  onRepoChange,
  repoStatus,
  busy,
  canCreate,
  onRefresh,
  onOpenCreate,
  onClose
}: BeadsPageHeaderProps): React.JSX.Element {
  const t = useTranslate()
  const showHostPicker = hostOptions.length > 1
  const hostComboboxOptions = useMemo<HostComboboxOption[]>(
    () =>
      hostOptions.map((host) => {
        const hostId = host.environmentId
          ? toRuntimeExecutionHostId(host.environmentId)
          : LOCAL_EXECUTION_HOST_ID
        return {
          id: host.key,
          label: host.label,
          triggerContent: (
            <span className="flex min-w-0 items-center gap-1.5">
              <HostRowIcon hostId={hostId} />
              <span className="truncate">{host.label}</span>
            </span>
          )
        }
      }),
    [hostOptions]
  )

  return (
    <RailPageHeader
      title={t('beads.header.title', 'Beads')}
      count={repoStatus?.initialized ? (repoStatus.summary?.total ?? null) : null}
      close={{
        label: t('beads.header.closeLabel', 'Close Beads'),
        tooltip: t('beads.header.closeTooltip', 'Back to workspace'),
        onClose
      }}
      scope={
        <div className="flex min-w-0 items-center gap-1.5">
          {showHostPicker ? (
            <HostCombobox
              value={selectedHostKey}
              onChange={onHostChange}
              options={hostComboboxOptions}
              placeholder={t('beads.header.hostPlaceholder', 'Host')}
              ariaLabel={t('beads.header.selectHostAria', 'Select host')}
              size="sm"
              className="h-7 w-auto max-w-44 gap-1.5 text-xs"
            />
          ) : null}
          {repos.length > 0 ? (
            <Select value={selectedRepoId ?? ''} onValueChange={onRepoChange}>
              <SelectTrigger size="sm" className="h-7 w-auto max-w-60 gap-1.5 text-xs">
                <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" />
                <SelectValue
                  placeholder={t('beads.header.selectRepository', 'Select repository')}
                />
              </SelectTrigger>
              <SelectContent>
                {repos.map((repo) => (
                  <SelectItem key={repo.repoId} value={repo.repoId}>
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          repo.hasBeads ? 'bg-foreground' : 'bg-muted-foreground/30'
                        )}
                      />
                      <span className="truncate">{repo.name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
      }
      meta={
        repoStatus?.prefix
          ? t('beads.header.prefixMeta', 'prefix {{prefix}}', { prefix: repoStatus.prefix })
          : undefined
      }
      actions={
        <>
          <RailPageRefreshButton
            label={t('beads.header.refreshLabel', 'Refresh beads')}
            busy={busy}
            onRefresh={onRefresh}
          />
          <RailPagePrimaryButton
            icon={<Plus className="size-3.5" />}
            label={t('beads.header.newBead', 'New bead')}
            aria-label={t('beads.header.newBead', 'New bead')}
            disabled={!canCreate}
            onClick={onOpenCreate}
          />
        </>
      }
    />
  )
}
