import { useCallback } from 'react'
import { toast } from 'sonner'
import type {
  BeadDetail,
  BeadsCreateInput,
  BeadsUpdateInput
} from '../../../../shared/beads/beads-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  addBeadComment,
  addBeadDependency,
  closeBead,
  createBead,
  initBeadsRepo,
  removeBeadDependency,
  reopenBead,
  updateBead
} from '@/runtime/beads/runtime-beads-client'
import { useTranslate } from '@/i18n/use-translate'

type UseBeadsMutationsArgs = {
  runtimeTarget: RuntimeClientTarget
  selectedRepoId: string | null
  loadRepos: () => Promise<void>
  loadList: () => Promise<void>
  loadDetail: (beadId: string | null) => Promise<void>
  setSelectedBeadId: (id: string | null) => void
  setSelectedBead: (bead: BeadDetail | null) => void
}

export function useBeadsMutations({
  runtimeTarget,
  selectedRepoId,
  loadRepos,
  loadList,
  loadDetail,
  setSelectedBeadId,
  setSelectedBead
}: UseBeadsMutationsArgs) {
  const t = useTranslate()

  const handleInitStealth = useCallback(async () => {
    if (!selectedRepoId) {
      return
    }
    await initBeadsRepo({ repoId: selectedRepoId }, { stealth: true }, runtimeTarget)
    toast.success(t('beads.toast.initializedStealth', 'Beads initialized in stealth mode.'))
    await loadRepos()
    await loadList()
  }, [loadList, loadRepos, runtimeTarget, selectedRepoId, t])

  const handleCreateBead = useCallback(
    async (input: BeadsCreateInput): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      const created = await createBead({ repoId: selectedRepoId }, input, runtimeTarget)
      toast.success(t('beads.toast.created', 'Created {{id}}', { id: created.id }))
      setSelectedBeadId(created.id)
      setSelectedBead(created)
      await loadList()
      await loadDetail(created.id)
      return created
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead, setSelectedBeadId, t]
  )

  const handleUpdateBead = useCallback(
    async (input: BeadsUpdateInput): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      const updated = await updateBead({ repoId: selectedRepoId }, input, runtimeTarget)
      setSelectedBead(updated)
      await loadList()
      await loadDetail(updated.id)
      return updated
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead, t]
  )

  const handleCloseBead = useCallback(
    async (id: string, reason?: string): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      const closed = await closeBead({ repoId: selectedRepoId }, id, reason, runtimeTarget)
      toast.success(t('beads.toast.closed', 'Closed {{id}}', { id }))
      setSelectedBead(closed)
      await loadList()
      await loadDetail(id)
      return closed
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead, t]
  )

  const handleReopenBead = useCallback(
    async (id: string, reason?: string): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      const reopened = await reopenBead({ repoId: selectedRepoId }, id, reason, runtimeTarget)
      toast.success(t('beads.toast.reopened', 'Reopened {{id}}', { id }))
      setSelectedBead(reopened)
      await loadList()
      await loadDetail(id)
      return reopened
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead, t]
  )

  const handleAddComment = useCallback(
    async (id: string, text: string): Promise<void> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      await addBeadComment({ repoId: selectedRepoId }, id, text, runtimeTarget)
      await loadList()
      await loadDetail(id)
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, t]
  )

  const handleAddBlocker = useCallback(
    async (issueId: string, dependsOnId: string): Promise<void> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      await addBeadDependency(
        { repoId: selectedRepoId },
        issueId,
        dependsOnId,
        'blocks',
        runtimeTarget
      )
      toast.success(t('beads.toast.addedBlocker', 'Added blocker {{id}}', { id: dependsOnId }))
      await loadList()
      await loadDetail(issueId)
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, t]
  )

  const handleRemoveBlocker = useCallback(
    async (issueId: string, dependsOnId: string): Promise<void> => {
      if (!selectedRepoId) {
        throw new Error(t('beads.errors.selectRepoFirst', 'Select a repository first.'))
      }
      await removeBeadDependency({ repoId: selectedRepoId }, issueId, dependsOnId, runtimeTarget)
      toast.success(t('beads.toast.removedBlocker', 'Removed blocker {{id}}', { id: dependsOnId }))
      await loadList()
      await loadDetail(issueId)
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, t]
  )

  return {
    handleInitStealth,
    handleCreateBead,
    handleUpdateBead,
    handleCloseBead,
    handleReopenBead,
    handleAddComment,
    handleAddBlocker,
    handleRemoveBlocker
  }
}
