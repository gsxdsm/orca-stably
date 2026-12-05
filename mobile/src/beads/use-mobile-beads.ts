import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { matchesBeadSearch, sortBeads } from '../../../src/shared/beads/beads-display'
import type {
  BeadDetail,
  BeadSummary,
  BeadTab,
  BeadsRepoEntry,
  BeadsRepoStatus
} from '../../../src/shared/beads/beads-types'
import type { ConnectionState } from '../transport/connection/connection-state'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  fetchBeadDetail,
  fetchBeadsList,
  fetchBeadsReady,
  fetchBeadsRepos,
  type BeadsRepoSelector
} from './beads-rpc'
import { useMobileBeadMutations } from './use-mobile-bead-mutations'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useMobileBeads({
  client,
  connState
}: {
  client: RpcClient | null
  connState: ConnectionState
}) {
  const connected = client !== null && connState === 'connected'

  const [repos, setRepos] = useState<BeadsRepoEntry[]>([])
  const [selectedRepoId, setSelectedRepoId] = useState<string | null>(null)
  const [loadingRepos, setLoadingRepos] = useState(false)

  const [activeTab, setActiveTab] = useState<BeadTab>('ready')
  const [searchQuery, setSearchQuery] = useState('')

  const [status, setStatus] = useState<BeadsRepoStatus | null>(null)
  const [items, setItems] = useState<BeadSummary[]>([])
  const [loadingList, setLoadingList] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selectedBeadId, setSelectedBeadId] = useState<string | null>(null)
  const [selectedBeadDetail, setSelectedBeadDetail] = useState<BeadDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const listReqIdRef = useRef(0)
  const detailReqIdRef = useRef(0)
  const focusedRef = useRef(false)

  const selectedRepo = useMemo(
    () => repos.find((repo) => repo.repoId === selectedRepoId) ?? null,
    [repos, selectedRepoId]
  )

  const repoSelector: BeadsRepoSelector | null = useMemo(
    () => (selectedRepo ? { repoId: selectedRepo.repoId, repoPath: selectedRepo.path } : null),
    [selectedRepo]
  )

  const filteredItems = useMemo(() => {
    const matching = items.filter((item) => matchesBeadSearch(item, searchQuery))
    return sortBeads(matching, 'priority')
  }, [items, searchQuery])

  const loadRepos = useCallback(async (): Promise<BeadsRepoEntry[]> => {
    if (!client || connState !== 'connected') {
      return []
    }
    setLoadingRepos(true)
    setError(null)
    try {
      const nextRepos = await fetchBeadsRepos(client)
      setRepos(nextRepos)
      setSelectedRepoId((current) => {
        if (current && nextRepos.some((repo) => repo.repoId === current)) {
          return current
        }
        const preferred = nextRepos.find((repo) => repo.hasBeads) ?? nextRepos[0]
        return preferred?.repoId ?? null
      })
      return nextRepos
    } catch (err) {
      setError(errorMessage(err))
      return []
    } finally {
      setLoadingRepos(false)
    }
  }, [client, connState])

  const loadList = useCallback(
    async (options: { isRefresh?: boolean; tab?: BeadTab; repo?: BeadsRepoSelector } = {}) => {
      const targetRepo = options.repo ?? repoSelector
      const targetTab = options.tab ?? activeTab
      if (!client || connState !== 'connected' || !targetRepo) {
        return
      }
      const reqId = ++listReqIdRef.current
      if (options.isRefresh) {
        setRefreshing(true)
      } else {
        setLoadingList(true)
      }
      setError(null)
      try {
        const result =
          targetTab === 'ready'
            ? await fetchBeadsReady(client, targetRepo)
            : await fetchBeadsList(client, targetRepo, { status: targetTab })
        if (listReqIdRef.current !== reqId) {
          return
        }
        setStatus(result.status)
        setItems(result.items)
      } catch (err) {
        if (listReqIdRef.current !== reqId) {
          return
        }
        setError(errorMessage(err))
      } finally {
        if (listReqIdRef.current === reqId) {
          setLoadingList(false)
          setRefreshing(false)
        }
      }
    },
    [activeTab, client, connState, repoSelector]
  )

  const loadDetail = useCallback(
    async (beadId: string | null, repo?: BeadsRepoSelector) => {
      const targetRepo = repo ?? repoSelector
      if (!client || connState !== 'connected' || !targetRepo || !beadId) {
        setSelectedBeadDetail(null)
        setDetailError(null)
        setLoadingDetail(false)
        return
      }
      const reqId = ++detailReqIdRef.current
      setLoadingDetail(true)
      setDetailError(null)
      try {
        const detail = await fetchBeadDetail(client, targetRepo, beadId, true)
        if (detailReqIdRef.current !== reqId) {
          return
        }
        setSelectedBeadDetail(detail)
      } catch (err) {
        if (detailReqIdRef.current !== reqId) {
          return
        }
        setDetailError(errorMessage(err))
      } finally {
        if (detailReqIdRef.current === reqId) {
          setLoadingDetail(false)
        }
      }
    },
    [client, connState, repoSelector]
  )

  useEffect(() => {
    if (connected) {
      void loadRepos()
    }
  }, [connected, loadRepos])

  useEffect(() => {
    if (connected && repoSelector) {
      void loadList()
    } else if (!repoSelector) {
      setStatus(null)
      setItems([])
    }
  }, [connected, repoSelector, activeTab, loadList])

  useEffect(() => {
    if (connected && repoSelector && selectedBeadId) {
      void loadDetail(selectedBeadId)
    } else if (!selectedBeadId) {
      setSelectedBeadDetail(null)
      setDetailError(null)
    }
  }, [connected, repoSelector, selectedBeadId, loadDetail])

  const refreshAll = useCallback(async () => {
    if (!connected) {
      return
    }
    if (!repoSelector) {
      await loadRepos()
      return
    }
    await Promise.all([
      loadList({ isRefresh: true }),
      selectedBeadId ? loadDetail(selectedBeadId) : Promise.resolve()
    ])
  }, [connected, loadDetail, loadList, loadRepos, repoSelector, selectedBeadId])

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true
      if (connected && repoSelector) {
        void loadList({ isRefresh: true })
        if (selectedBeadId) {
          void loadDetail(selectedBeadId)
        }
      }
      return () => {
        focusedRef.current = false
      }
    }, [connected, loadDetail, loadList, repoSelector, selectedBeadId])
  )

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && focusedRef.current && connected && repoSelector) {
        void loadList({ isRefresh: true })
        if (selectedBeadId) {
          void loadDetail(selectedBeadId)
        }
      }
    })
    return () => subscription.remove()
  }, [connected, loadDetail, loadList, repoSelector, selectedBeadId])

  const selectRepo = useCallback((repoId: string) => {
    setSelectedRepoId(repoId)
    setSelectedBeadId(null)
    setSelectedBeadDetail(null)
    setDetailError(null)
    setStatus(null)
    setItems([])
  }, [])

  const mutations = useMobileBeadMutations({
    client,
    repoSelector,
    setStatus,
    setRepos,
    setSelectedBeadId,
    setSelectedBeadDetail,
    loadList,
    loadDetail
  })

  return {
    connected,
    repos,
    selectedRepo,
    selectedRepoId,
    selectRepo,
    loadingRepos,
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    status,
    items,
    filteredItems,
    loadingList,
    refreshing,
    error,
    selectedBeadId,
    setSelectedBeadId,
    selectedBeadDetail,
    loadingDetail,
    detailError,
    loadRepos,
    refreshAll,
    reloadDetail: () => void loadDetail(selectedBeadId),
    ...mutations
  }
}
