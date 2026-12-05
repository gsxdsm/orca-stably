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
  const handleInitStealth = useCallback(async () => {
    if (!selectedRepoId) {
      return
    }
    await initBeadsRepo({ repoId: selectedRepoId }, { stealth: true }, runtimeTarget)
    toast.success('Beads initialized in stealth mode.')
    await loadRepos()
    await loadList()
  }, [loadList, loadRepos, runtimeTarget, selectedRepoId])

  const handleCreateBead = useCallback(
    async (input: BeadsCreateInput): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      const created = await createBead({ repoId: selectedRepoId }, input, runtimeTarget)
      toast.success(`Created ${created.id}`)
      setSelectedBeadId(created.id)
      setSelectedBead(created)
      await loadList()
      await loadDetail(created.id)
      return created
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead, setSelectedBeadId]
  )

  const handleUpdateBead = useCallback(
    async (input: BeadsUpdateInput): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      const updated = await updateBead({ repoId: selectedRepoId }, input, runtimeTarget)
      setSelectedBead(updated)
      await loadList()
      await loadDetail(updated.id)
      return updated
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead]
  )

  const handleCloseBead = useCallback(
    async (id: string, reason?: string): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      const closed = await closeBead({ repoId: selectedRepoId }, id, reason, runtimeTarget)
      toast.success(`Closed ${id}`)
      setSelectedBead(closed)
      await loadList()
      await loadDetail(id)
      return closed
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead]
  )

  const handleReopenBead = useCallback(
    async (id: string, reason?: string): Promise<BeadDetail> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      const reopened = await reopenBead({ repoId: selectedRepoId }, id, reason, runtimeTarget)
      toast.success(`Reopened ${id}`)
      setSelectedBead(reopened)
      await loadList()
      await loadDetail(id)
      return reopened
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId, setSelectedBead]
  )

  const handleAddComment = useCallback(
    async (id: string, text: string): Promise<void> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      await addBeadComment({ repoId: selectedRepoId }, id, text, runtimeTarget)
      await loadList()
      await loadDetail(id)
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId]
  )

  const handleAddBlocker = useCallback(
    async (issueId: string, dependsOnId: string): Promise<void> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      await addBeadDependency(
        { repoId: selectedRepoId },
        issueId,
        dependsOnId,
        'blocks',
        runtimeTarget
      )
      toast.success(`Added blocker ${dependsOnId}`)
      await loadList()
      await loadDetail(issueId)
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId]
  )

  const handleRemoveBlocker = useCallback(
    async (issueId: string, dependsOnId: string): Promise<void> => {
      if (!selectedRepoId) {
        throw new Error('Select a repository first.')
      }
      await removeBeadDependency({ repoId: selectedRepoId }, issueId, dependsOnId, runtimeTarget)
      toast.success(`Removed blocker ${dependsOnId}`)
      await loadList()
      await loadDetail(issueId)
    },
    [loadDetail, loadList, runtimeTarget, selectedRepoId]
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
