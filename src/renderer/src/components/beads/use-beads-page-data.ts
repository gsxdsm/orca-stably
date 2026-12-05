import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  BeadDetail,
  BeadPriority,
  BeadsRepoEntry,
  BeadsRepoStatus,
  BeadSummary,
  BeadTab
} from '../../../../shared/beads/beads-types'
import { matchesBeadSearch, sortBeads } from '../../../../shared/beads/beads-display'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  getBeadsStatus,
  listBeads,
  listBeadsRepos,
  listReadyBeads,
  showBead
} from '@/runtime/beads/runtime-beads-client'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { getSingleFocusedRuntimeEnvironmentId } from '@/lib/workspace/ownership/single-runtime-legacy-owner'
import { getIndexedWorktreeMap } from '@/store/slices/worktrees/listing/worktree-catalog-index'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import { useAppStore } from '@/store/index'
import { useMountedRef } from '@/hooks/useMountedRef'
import type { BeadsHostOption } from './beads-presentation'
import { useBeadsMutations } from './use-beads-mutations'

const FOCUS_REFRESH_DEBOUNCE_MS = 1500
const LIST_LIMIT = 200

function pickDefaultRepoId(
  repos: readonly BeadsRepoEntry[],
  activeRepoId: string | null
): string | null {
  if (repos.length === 0) {
    return null
  }
  if (activeRepoId && repos.some((repo) => repo.repoId === activeRepoId)) {
    return activeRepoId
  }
  return repos.find((repo) => repo.hasBeads)?.repoId ?? repos[0]?.repoId ?? null
}

export function useBeadsPageData() {
  const mountedRef = useMountedRef()
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)
  const initialEnvId = useAppStore((s) => getSingleFocusedRuntimeEnvironmentId(s))
  const activeRepoId = useAppStore((s) => {
    if (!s.activeWorktreeId) {
      return null
    }
    return getIndexedWorktreeMap(selectWorktreesByRepo(s)).get(s.activeWorktreeId)?.repoId ?? null
  })

  const [selectedHostKey, setSelectedHostKey] = useState<string>(() => initialEnvId ?? 'local')
  const hostOptions = useMemo<BeadsHostOption[]>(() => {
    const options: BeadsHostOption[] = [
      { key: 'local', label: 'This machine', environmentId: null }
    ]
    for (const env of runtimeEnvironments) {
      options.push({ key: env.id, label: env.name || env.id, environmentId: env.id })
    }
    return options
  }, [runtimeEnvironments])

  const runtimeTarget = useMemo<RuntimeClientTarget>(() => {
    const envId = selectedHostKey === 'local' ? null : selectedHostKey
    return runtimeTargetForOwnerEnvironment(envId)
  }, [selectedHostKey])

  const [repos, setRepos] = useState<BeadsRepoEntry[]>([])
  const [reposLoading, setReposLoading] = useState(true)
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<BeadTab>('ready')
  const [searchQuery, setSearchQuery] = useState('')
  const [priorityFilter, setPriorityFilter] = useState<BeadPriority | 'all'>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')

  const [repoStatus, setRepoStatus] = useState<BeadsRepoStatus | null>(null)
  const [items, setItems] = useState<BeadSummary[]>([])
  const [listLoading, setListLoading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  const [selectedBeadId, setSelectedBeadId] = useState<string | null>(null)
  const [selectedBead, setSelectedBead] = useState<BeadDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const reposGenRef = useRef(0)
  const listGenRef = useRef(0)
  const detailGenRef = useRef(0)
  const lastFocusRefreshRef = useRef(0)

  const selectedRepo = useMemo(
    () => repos.find((repo) => repo.repoId === selectedRepoId) ?? null,
    [repos, selectedRepoId]
  )

  const loadRepos = useCallback(async () => {
    const gen = ++reposGenRef.current
    setReposLoading(true)
    setListError(null)
    try {
      const nextRepos = await listBeadsRepos(runtimeTarget)
      if (!mountedRef.current || gen !== reposGenRef.current) {
        return
      }
      setRepos(nextRepos)
      setSelectedRepoId((current) =>
        current && nextRepos.some((repo) => repo.repoId === current)
          ? current
          : pickDefaultRepoId(nextRepos, activeRepoId)
      )
    } catch (error) {
      if (!mountedRef.current || gen !== reposGenRef.current) {
        return
      }
      setRepos([])
      setSelectedRepoId(null)
      setListError(readIpcErrorDetail(error) ?? 'Failed to load repositories.')
    } finally {
      if (mountedRef.current && gen === reposGenRef.current) {
        setReposLoading(false)
      }
    }
  }, [activeRepoId, mountedRef, runtimeTarget])

  const loadList = useCallback(async () => {
    if (!selectedRepoId) {
      setRepoStatus(null)
      setItems([])
      return
    }
    const gen = ++listGenRef.current
    setListLoading(true)
    setListError(null)
    try {
      const repoTarget = { repoId: selectedRepoId }
      const status = await getBeadsStatus(repoTarget, runtimeTarget)
      if (!mountedRef.current || gen !== listGenRef.current) {
        return
      }
      setRepoStatus(status)
      if (!status.available || !status.initialized) {
        setItems([])
        setSelectedBeadId(null)
        setSelectedBead(null)
        return
      }
      const commonFilter = {
        ...(priorityFilter !== 'all' ? { priority: priorityFilter } : {}),
        ...(typeFilter !== 'all' ? { type: typeFilter } : {}),
        limit: LIST_LIMIT
      }
      const result =
        activeTab === 'ready'
          ? await listReadyBeads(repoTarget, commonFilter, runtimeTarget)
          : await listBeads(
              repoTarget,
              { ...commonFilter, status: activeTab === 'all' ? 'all' : activeTab },
              runtimeTarget
            )
      if (!mountedRef.current || gen !== listGenRef.current) {
        return
      }
      setRepoStatus(result.status)
      setItems(result.items)
      setSelectedBeadId((current) =>
        current && result.items.some((item) => item.id === current)
          ? current
          : (result.items[0]?.id ?? null)
      )
    } catch (error) {
      if (!mountedRef.current || gen !== listGenRef.current) {
        return
      }
      setListError(readIpcErrorDetail(error) ?? 'Failed to load beads.')
    } finally {
      if (mountedRef.current && gen === listGenRef.current) {
        setListLoading(false)
      }
    }
  }, [activeTab, mountedRef, priorityFilter, runtimeTarget, selectedRepoId, typeFilter])

  const loadDetail = useCallback(
    async (beadId: string | null) => {
      if (!selectedRepoId || !beadId) {
        setSelectedBead(null)
        setDetailError(null)
        return
      }
      const gen = ++detailGenRef.current
      setDetailLoading(true)
      setDetailError(null)
      try {
        const detail = await showBead(
          { repoId: selectedRepoId },
          beadId,
          { includeHistory: true },
          runtimeTarget
        )
        if (!mountedRef.current || gen !== detailGenRef.current) {
          return
        }
        setSelectedBead(detail)
      } catch (error) {
        if (!mountedRef.current || gen !== detailGenRef.current) {
          return
        }
        setDetailError(readIpcErrorDetail(error) ?? `Failed to load bead ${beadId}.`)
      } finally {
        if (mountedRef.current && gen === detailGenRef.current) {
          setDetailLoading(false)
        }
      }
    },
    [mountedRef, runtimeTarget, selectedRepoId]
  )

  useEffect(() => {
    void loadRepos()
  }, [loadRepos])

  useEffect(() => {
    void loadList()
  }, [loadList])

  useEffect(() => {
    void loadDetail(selectedBeadId)
  }, [loadDetail, selectedBeadId])

  const refreshAll = useCallback(async () => {
    await loadList()
    if (selectedBeadId) {
      await loadDetail(selectedBeadId)
    }
  }, [loadDetail, loadList, selectedBeadId])

  useEffect(() => {
    const handleFocus = (): void => {
      const now = Date.now()
      if (now - lastFocusRefreshRef.current < FOCUS_REFRESH_DEBOUNCE_MS) {
        return
      }
      lastFocusRefreshRef.current = now
      void refreshAll()
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [refreshAll])

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => matchesBeadSearch(item, searchQuery))
    return sortBeads(filtered, 'priority')
  }, [items, searchQuery])

  const handleHostChange = useCallback((hostKey: string) => {
    setSelectedHostKey(hostKey)
    setSelectedRepoId(null)
    setSelectedBeadId(null)
    setSelectedBead(null)
  }, [])

  const handleRepoChange = useCallback((repoId: string) => {
    setSelectedRepoId(repoId)
    setSelectedBeadId(null)
    setSelectedBead(null)
  }, [])

  const selectBeadById = useCallback((id: string) => {
    setSelectedBeadId(id)
  }, [])

  const mutations = useBeadsMutations({
    runtimeTarget,
    selectedRepoId,
    loadRepos,
    loadList,
    loadDetail,
    setSelectedBeadId,
    setSelectedBead
  })

  return {
    hostOptions,
    selectedHostKey,
    handleHostChange,
    repos,
    reposLoading,
    selectedRepoId,
    selectedRepo,
    handleRepoChange,
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    priorityFilter,
    setPriorityFilter,
    typeFilter,
    setTypeFilter,
    repoStatus,
    items,
    visibleItems,
    listLoading,
    listError,
    selectedBeadId,
    selectedBead,
    detailLoading,
    detailError,
    selectBeadById,
    refreshAll,
    reloadRepos: loadRepos,
    ...mutations
  }
}
