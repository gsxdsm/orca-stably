import React from 'react'
import { FolderGit2, Plus, Server } from 'lucide-react'
import type { BeadsRepoEntry, BeadsRepoStatus } from '../../../../shared/beads/beads-types'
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
  const showHostPicker = hostOptions.length > 1

  return (
    <RailPageHeader
      title="Beads"
      count={repoStatus?.initialized ? (repoStatus.summary?.total ?? null) : null}
      close={{
        label: 'Close Beads',
        tooltip: 'Back to workspace',
        onClose
      }}
      scope={
        <div className="flex min-w-0 items-center gap-1.5">
          {showHostPicker ? (
            <Select value={selectedHostKey} onValueChange={onHostChange}>
              <SelectTrigger size="sm" className="h-7 w-auto max-w-44 gap-1.5 text-xs">
                <Server className="size-3.5 shrink-0 text-muted-foreground" />
                <SelectValue placeholder="Host" />
              </SelectTrigger>
              <SelectContent>
                {hostOptions.map((host) => (
                  <SelectItem key={host.key} value={host.key}>
                    {host.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {repos.length > 0 ? (
            <Select value={selectedRepoId ?? ''} onValueChange={onRepoChange}>
              <SelectTrigger size="sm" className="h-7 w-auto max-w-60 gap-1.5 text-xs">
                <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" />
                <SelectValue placeholder="Select repository" />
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
      meta={repoStatus?.prefix ? `prefix ${repoStatus.prefix}` : undefined}
      actions={
        <>
          <RailPageRefreshButton label="Refresh beads" busy={busy} onRefresh={onRefresh} />
          <RailPagePrimaryButton
            icon={<Plus className="size-3.5" />}
            label="New bead"
            aria-label="New bead"
            disabled={!canCreate}
            onClick={onOpenCreate}
          />
        </>
      }
    />
  )
}
