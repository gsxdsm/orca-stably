import { useCallback, useState } from 'react'
import type {
  BeadDetail,
  BeadDependencyType,
  BeadsCreateInput,
  BeadsRepoEntry,
  BeadsRepoStatus,
  BeadsUpdateInput
} from '../../../src/shared/beads/beads-types'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  addBeadCommentRpc,
  addBeadDependencyRpc,
  closeBeadRpc,
  createBeadRpc,
  initBeadsRepo,
  removeBeadDependencyRpc,
  reopenBeadRpc,
  updateBeadRpc,
  type BeadsRepoSelector
} from './beads-rpc'

export function useMobileBeadMutations({
  client,
  repoSelector,
  setStatus,
  setRepos,
  setSelectedBeadId,
  setSelectedBeadDetail,
  loadList,
  loadDetail
}: {
  client: RpcClient | null
  repoSelector: BeadsRepoSelector | null
  setStatus: (status: BeadsRepoStatus | null) => void
  setRepos: React.Dispatch<React.SetStateAction<BeadsRepoEntry[]>>
  setSelectedBeadId: (id: string | null) => void
  setSelectedBeadDetail: (detail: BeadDetail | null) => void
  loadList: (options?: { isRefresh?: boolean; repo?: BeadsRepoSelector }) => Promise<void>
  loadDetail: (beadId: string | null, repo?: BeadsRepoSelector) => Promise<void>
}) {
  const [mutating, setMutating] = useState(false)

  const runMutation = useCallback(
    async <T>(
      work: (activeClient: RpcClient, activeRepo: BeadsRepoSelector) => Promise<T>
    ): Promise<T> => {
      if (!client || !repoSelector) {
        throw new Error('Not connected to a repository')
      }
      setMutating(true)
      try {
        return await work(client, repoSelector)
      } finally {
        setMutating(false)
      }
    },
    [client, repoSelector]
  )

  const initStealth = useCallback(async () => {
    await runMutation(async (activeClient, activeRepo) => {
      const nextStatus = await initBeadsRepo(activeClient, activeRepo, { stealth: true })
      setStatus(nextStatus)
      setRepos((prev) =>
        prev.map((repo) => (repo.repoId === activeRepo.repoId ? { ...repo, hasBeads: true } : repo))
      )
      await loadList({ isRefresh: true, repo: activeRepo })
    })
  }, [loadList, runMutation, setRepos, setStatus])

  const createBead = useCallback(
    async (input: BeadsCreateInput): Promise<BeadDetail> =>
      runMutation(async (activeClient, activeRepo) => {
        const created = await createBeadRpc(activeClient, activeRepo, input)
        setSelectedBeadId(created.id)
        setSelectedBeadDetail(created)
        await loadList({ isRefresh: true, repo: activeRepo })
        return created
      }),
    [loadList, runMutation, setSelectedBeadDetail, setSelectedBeadId]
  )

  const updateBead = useCallback(
    async (input: BeadsUpdateInput): Promise<BeadDetail> =>
      runMutation(async (activeClient, activeRepo) => {
        const updated = await updateBeadRpc(activeClient, activeRepo, input)
        setSelectedBeadDetail(updated)
        await Promise.all([
          loadList({ isRefresh: true, repo: activeRepo }),
          loadDetail(updated.id, activeRepo)
        ])
        return updated
      }),
    [loadDetail, loadList, runMutation, setSelectedBeadDetail]
  )

  const closeBead = useCallback(
    async (id: string, reason?: string): Promise<BeadDetail> =>
      runMutation(async (activeClient, activeRepo) => {
        const closed = await closeBeadRpc(activeClient, activeRepo, id, reason)
        setSelectedBeadDetail(closed)
        await Promise.all([
          loadList({ isRefresh: true, repo: activeRepo }),
          loadDetail(closed.id, activeRepo)
        ])
        return closed
      }),
    [loadDetail, loadList, runMutation, setSelectedBeadDetail]
  )

  const reopenBead = useCallback(
    async (id: string, reason?: string): Promise<BeadDetail> =>
      runMutation(async (activeClient, activeRepo) => {
        const reopened = await reopenBeadRpc(activeClient, activeRepo, id, reason)
        setSelectedBeadDetail(reopened)
        await Promise.all([
          loadList({ isRefresh: true, repo: activeRepo }),
          loadDetail(reopened.id, activeRepo)
        ])
        return reopened
      }),
    [loadDetail, loadList, runMutation, setSelectedBeadDetail]
  )

  const addComment = useCallback(
    async (id: string, text: string) =>
      runMutation(async (activeClient, activeRepo) => {
        await addBeadCommentRpc(activeClient, activeRepo, id, text)
        await Promise.all([
          loadList({ isRefresh: true, repo: activeRepo }),
          loadDetail(id, activeRepo)
        ])
      }),
    [loadDetail, loadList, runMutation]
  )

  const addDependency = useCallback(
    async (issueId: string, dependsOnId: string, depType: BeadDependencyType = 'blocks') =>
      runMutation(async (activeClient, activeRepo) => {
        await addBeadDependencyRpc(activeClient, activeRepo, issueId, dependsOnId, depType)
        await Promise.all([
          loadList({ isRefresh: true, repo: activeRepo }),
          loadDetail(issueId, activeRepo)
        ])
      }),
    [loadDetail, loadList, runMutation]
  )

  const removeDependency = useCallback(
    async (issueId: string, dependsOnId: string) =>
      runMutation(async (activeClient, activeRepo) => {
        await removeBeadDependencyRpc(activeClient, activeRepo, issueId, dependsOnId)
        await Promise.all([
          loadList({ isRefresh: true, repo: activeRepo }),
          loadDetail(issueId, activeRepo)
        ])
      }),
    [loadDetail, loadList, runMutation]
  )

  return {
    mutating,
    initStealth,
    createBead,
    updateBead,
    closeBead,
    reopenBead,
    addComment,
    addDependency,
    removeDependency
  }
}
