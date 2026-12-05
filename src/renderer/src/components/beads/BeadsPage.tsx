import React, { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { RailPage, RailPageBody, RailPageNotice } from '@/components/rail-page/RailPage'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { useBeadsPageData } from './use-beads-page-data'
import { BeadsPageHeader } from './BeadsPageHeader'
import { BeadsToolbar } from './BeadsToolbar'
import {
  BeadsErrorBanner,
  BeadsMissingCliState,
  BeadsNoReposState,
  BeadsUninitializedState
} from './BeadsEmptyStates'
import { BeadsListPane } from './BeadsListPane'
import { BeadDetailPane } from './BeadDetailPane'
import { CreateBeadDialog } from './CreateBeadDialog'

export default function BeadsPage(): React.JSX.Element {
  const t = useTranslate()
  const closeBeadsPage = useAppStore((s) => s.closeBeadsPage)
  const [createOpen, setCreateOpen] = useState(false)
  const data = useBeadsPageData()

  const isReady = Boolean(data.repoStatus?.available && data.repoStatus?.initialized)
  const hasSearchOrFilter =
    data.searchQuery.trim().length > 0 || data.priorityFilter !== 'all' || data.typeFilter !== 'all'

  return (
    <RailPage as="main" aria-label={t('beads.page.ariaLabel', 'Beads')}>
      <BeadsPageHeader
        hostOptions={data.hostOptions}
        selectedHostKey={data.selectedHostKey}
        onHostChange={data.handleHostChange}
        repos={data.repos}
        selectedRepoId={data.selectedRepoId}
        onRepoChange={data.handleRepoChange}
        repoStatus={data.repoStatus}
        busy={data.reposLoading || data.listLoading}
        canCreate={isReady}
        onRefresh={() => void data.refreshAll()}
        onOpenCreate={() => setCreateOpen(true)}
        onClose={closeBeadsPage}
      />

      {isReady ? (
        <BeadsToolbar
          activeTab={data.activeTab}
          onTabChange={data.setActiveTab}
          summary={data.repoStatus?.summary}
          searchQuery={data.searchQuery}
          onSearchChange={data.setSearchQuery}
          priorityFilter={data.priorityFilter}
          onPriorityFilterChange={data.setPriorityFilter}
          typeFilter={data.typeFilter}
          onTypeFilterChange={data.setTypeFilter}
        />
      ) : null}

      <RailPageNotice>
        {data.listError ? (
          <BeadsErrorBanner message={data.listError} onRetry={() => void data.refreshAll()} />
        ) : null}
      </RailPageNotice>

      <RailPageBody>
        {data.reposLoading && data.repos.length === 0 ? (
          <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            {t('beads.page.loadingRepos', 'Loading repositories…')}
          </div>
        ) : data.repos.length === 0 ? (
          <BeadsNoReposState onRetry={() => void data.reloadRepos()} />
        ) : data.repoStatus && !data.repoStatus.available ? (
          <BeadsMissingCliState onRetry={() => void data.refreshAll()} />
        ) : data.repoStatus && !data.repoStatus.initialized ? (
          <BeadsUninitializedState
            repoName={data.selectedRepo?.name ?? t('beads.page.thisRepository', 'this repository')}
            onInitStealth={data.handleInitStealth}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-row divide-x divide-border">
            <div className="flex min-h-0 w-[38%] min-w-72 max-w-md shrink-0 flex-col">
              <BeadsListPane
                items={data.visibleItems}
                selectedBeadId={data.selectedBeadId}
                loading={data.listLoading}
                hasSearchOrFilter={hasSearchOrFilter}
                onSelectBead={data.selectBeadById}
                onOpenCreate={() => setCreateOpen(true)}
              />
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <BeadDetailPane
                bead={data.selectedBead}
                loading={data.detailLoading}
                error={data.detailError}
                onRetry={() => void data.refreshAll()}
                onSelectBead={data.selectBeadById}
                onUpdate={data.handleUpdateBead}
                onCloseBead={data.handleCloseBead}
                onReopenBead={data.handleReopenBead}
                onAddComment={data.handleAddComment}
                onAddBlocker={data.handleAddBlocker}
                onRemoveBlocker={data.handleRemoveBlocker}
              />
            </div>
          </div>
        )}
      </RailPageBody>

      <CreateBeadDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={data.handleCreateBead}
      />
    </RailPage>
  )
}
