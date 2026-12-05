import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocalSearchParams } from 'expo-router'
import { ChevronLeft, CircleDot, FolderGit2, Plus, RefreshCw } from 'lucide-react-native'
import type { BeadPriority, BeadStatus } from '../../../src/shared/beads/beads-types'
import { BottomDrawerModalHost } from '../components/bottom-drawer/bottom-drawer-modal-host'
import { MobileOfflineState, MobileStateView } from '../components/feedback/MobileStateView'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import { NavBar, NavBarTitleButton } from '../components/nav-bar/NavBar'
import { NavBarButton } from '../components/nav-bar/NavBarButton'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { PickerModal, type PickerOption } from '../components/sheets/PickerModal'
import { loadHosts, peekHosts } from '../host-catalog/host-store'
import { useFoldSplit } from '../layout/use-fold-split'
import { firstParam } from '../navigation/route-param-reader'
import { useBackClaim } from '../navigation/use-back-claim'
import { useRouteHandoff } from '../navigation/route-handoff'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useForceReconnect, useHostClient } from '../transport/connection/host-client-hooks'
import { beadsCommonStylesSheet } from './beads-styles'
import { MobileBeadCloseModal } from './MobileBeadCloseModal'
import { MobileBeadCreateModal } from './MobileBeadCreateModal'
import { MobileBeadDetail } from './MobileBeadDetail'
import { MobileBeadEditModal } from './MobileBeadEditModal'
import { MobileBeadList } from './MobileBeadList'
import { useMobileBeads } from './use-mobile-beads'

const SPLIT_MIN_WIDTH = 680

export function MobileBeadsScreen() {
  const colors = useMobileColors()
  const common = useThemedStyles(beadsCommonStylesSheet)
  const router = useRouteHandoff()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const foldSplit = useFoldSplit()

  const params = useLocalSearchParams<{ hostId?: string | string[] }>()
  const hostId = firstParam(params.hostId)
  const { client, state: connState } = useHostClient(hostId)
  const forceReconnect = useForceReconnect()

  const [hostName, setHostName] = useState(
    () => peekHosts()?.find((host) => host.id === hostId)?.name ?? ''
  )
  useEffect(() => {
    if (!hostId) {
      return
    }
    let cancelled = false
    void loadHosts().then((hosts) => {
      if (cancelled) {
        return
      }
      const found = hosts.find((host) => host.id === hostId)
      if (found) {
        setHostName(found.name)
      }
    })
    return () => {
      cancelled = true
    }
  }, [hostId])

  const beads = useMobileBeads({ client, connState })
  const { message: toastMessage, showToast } = useTransientToast()

  const [repoPickerOpen, setRepoPickerOpen] = useState(false)
  const [initConfirmOpen, setInitConfirmOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)

  const verticalFold = foldSplit?.axis === 'vertical' ? foldSplit : null
  const isSplit = verticalFold !== null || width >= SPLIT_MIN_WIDTH
  const showingCompactDetail = !isSplit && beads.selectedBeadId !== null

  useBackClaim(() => {
    if (showingCompactDetail) {
      beads.setSelectedBeadId(null)
      return true
    }
    return false
  })

  const initialized = Boolean(beads.status?.available && beads.status?.initialized)

  const repoOptions: PickerOption<string>[] = useMemo(
    () =>
      beads.repos.map((repo) => ({
        value: repo.repoId,
        label: repo.name,
        subtitle: repo.hasBeads ? 'Beads initialized' : repo.path,
        renderIcon: () =>
          repo.hasBeads ? (
            <CircleDot size={16} color={colors.statusGreen} />
          ) : (
            <FolderGit2 size={16} color={colors.textMuted} />
          )
      })),
    [beads.repos, colors.statusGreen, colors.textMuted]
  )

  const handleBack = useCallback(() => {
    if (showingCompactDetail) {
      beads.setSelectedBeadId(null)
    } else {
      router.back()
    }
  }, [beads, router, showingCompactDetail])

  const handleQuickStatus = useCallback(
    async (status: BeadStatus) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.updateBead({ id: beads.selectedBeadId, status })
        showToast('Status updated')
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast]
  )

  const handleQuickPriority = useCallback(
    async (priority: BeadPriority) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.updateBead({ id: beads.selectedBeadId, priority })
        showToast('Priority updated')
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast]
  )

  const handleReopen = useCallback(async () => {
    if (!beads.selectedBeadId) {
      return
    }
    try {
      await beads.reopenBead(beads.selectedBeadId)
      showToast('Bead reopened')
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err))
    }
  }, [beads, showToast])

  const handleAddComment = useCallback(
    async (text: string) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.addComment(beads.selectedBeadId, text)
        showToast('Comment added')
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast]
  )

  const handleAddBlocker = useCallback(
    async (dependsOnId: string) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.addDependency(beads.selectedBeadId, dependsOnId, 'blocks')
        showToast(`Blocked by ${dependsOnId}`)
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast]
  )

  const handleRemoveBlocker = useCallback(
    async (dependsOnId: string) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.removeDependency(beads.selectedBeadId, dependsOnId)
        showToast(`Removed blocker ${dependsOnId}`)
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast]
  )

  const handleConfirmInitStealth = useCallback(async () => {
    try {
      await beads.initStealth()
      showToast('Beads initialized (stealth)')
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err))
    }
  }, [beads, showToast])

  const reconnect = useMemo(
    () =>
      hostId && forceReconnect
        ? () => void forceReconnect(hostId)
        : client
          ? () => client.notifyForeground('focus')
          : null,
    [client, forceReconnect, hostId]
  )

  const connecting = connState === 'connecting' || connState === 'reconnecting'

  const listPane = (
    <MobileBeadList
      hasRepos={beads.repos.length > 0 || beads.loadingRepos}
      status={beads.status}
      activeTab={beads.activeTab}
      onSelectTab={beads.setActiveTab}
      searchQuery={beads.searchQuery}
      onChangeSearch={beads.setSearchQuery}
      items={beads.filteredItems}
      selectedBeadId={beads.selectedBeadId}
      highlightSelected={isSplit}
      loading={beads.loadingRepos || beads.loadingList}
      refreshing={beads.refreshing}
      mutating={beads.mutating}
      error={beads.error}
      bottomInset={insets.bottom}
      onSelectBead={beads.setSelectedBeadId}
      onRefresh={() => void beads.refreshAll()}
      onRequestInitStealth={() => setInitConfirmOpen(true)}
      onCreateBead={() => setCreateOpen(true)}
    />
  )

  const detailPane = (
    <MobileBeadDetail
      bead={beads.selectedBeadDetail}
      loading={beads.loadingDetail}
      error={beads.detailError}
      mutating={beads.mutating}
      bottomInset={insets.bottom}
      onRetry={beads.reloadDetail}
      onSelectBead={beads.setSelectedBeadId}
      onEdit={() => setEditOpen(true)}
      onOpenCloseModal={() => setCloseOpen(true)}
      onQuickStatus={handleQuickStatus}
      onQuickPriority={handleQuickPriority}
      onReopen={handleReopen}
      onAddComment={handleAddComment}
      onAddBlocker={handleAddBlocker}
      onRemoveBlocker={handleRemoveBlocker}
    />
  )

  const navCenter = showingCompactDetail ? undefined : beads.repos.length > 0 ? (
    <NavBarTitleButton
      title="Beads"
      subtitle={beads.selectedRepo?.name ?? (hostName || 'Select repository')}
      onPress={() => setRepoPickerOpen(true)}
      accessibilityLabel="Switch repository"
    />
  ) : undefined

  const navTrailing = (
    <>
      {initialized ? (
        <NavBarButton
          icon={Plus}
          accessibilityLabel="New bead"
          onPress={() => setCreateOpen(true)}
          disabled={!beads.connected}
        />
      ) : null}
      <NavBarButton
        icon={beads.refreshing ? RefreshingIcon : RefreshCw}
        accessibilityLabel="Refresh beads"
        onPress={() => void beads.refreshAll()}
        disabled={!beads.connected || beads.refreshing}
      />
    </>
  )

  return (
    <BottomDrawerModalHost>
      <SafeAreaView style={common.screen} edges={['top']}>
        <NavBar
          leading={
            <NavBarButton
              icon={ChevronLeft}
              accessibilityLabel={showingCompactDetail ? 'Back to list' : 'Back'}
              onPress={handleBack}
            />
          }
          title={showingCompactDetail ? (beads.selectedBeadId ?? 'Bead') : 'Beads'}
          subtitle={
            showingCompactDetail
              ? (beads.selectedRepo?.name ?? undefined)
              : beads.repos.length === 0
                ? hostName || undefined
                : undefined
          }
          center={navCenter}
          trailing={navTrailing}
          refreshing={beads.refreshing}
        />

        {!beads.connected ? (
          connecting ? (
            <MobileStateView
              loading
              title={hostName ? `Connecting to ${hostName}…` : 'Connecting…'}
            />
          ) : (
            <MobileOfflineState hostName={hostName} onReconnect={reconnect} />
          )
        ) : isSplit ? (
          <View style={common.splitRow}>
            <View
              style={
                verticalFold
                  ? { width: verticalFold.start }
                  : { width: '40%', minWidth: 280, maxWidth: 440 }
              }
            >
              {listPane}
            </View>
            {verticalFold ? (
              <View
                style={[
                  common.hingeSpacer,
                  { width: Math.max(0, verticalFold.end - verticalFold.start) }
                ]}
              />
            ) : (
              <View style={common.hairlineDivider} />
            )}
            <View style={common.pane}>{detailPane}</View>
          </View>
        ) : showingCompactDetail ? (
          <View style={common.pane}>{detailPane}</View>
        ) : (
          <View style={common.pane}>{listPane}</View>
        )}

        <TransientToast message={toastMessage} bottomInset={insets.bottom} />
      </SafeAreaView>

      <PickerModal
        visible={repoPickerOpen}
        title="Repository"
        subtitle={hostName || undefined}
        options={repoOptions}
        selected={beads.selectedRepoId ?? ''}
        searchable={beads.repos.length > 6}
        onSelect={beads.selectRepo}
        onClose={() => setRepoPickerOpen(false)}
      />

      <ConfirmModal
        visible={initConfirmOpen}
        title="Initialize beads (stealth)"
        message="This runs `bd init --stealth` in the selected repository and adds `.beads` to local `.git/info/exclude` without modifying tracked git files."
        confirmLabel="Initialize"
        onConfirm={() => void handleConfirmInitStealth()}
        onCancel={() => setInitConfirmOpen(false)}
      />

      <MobileBeadCreateModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={async (input) => {
          await beads.createBead(input)
          showToast('Bead created')
        }}
      />

      <MobileBeadEditModal
        visible={editOpen}
        bead={beads.selectedBeadDetail}
        onClose={() => setEditOpen(false)}
        onSave={async (input) => {
          await beads.updateBead(input)
          showToast('Bead updated')
        }}
      />

      <MobileBeadCloseModal
        visible={closeOpen}
        beadId={beads.selectedBeadId}
        onClose={() => setCloseOpen(false)}
        onConfirmClose={async (reason) => {
          if (!beads.selectedBeadId) {
            return
          }
          await beads.closeBead(beads.selectedBeadId, reason)
          showToast('Bead closed')
        }}
      />
    </BottomDrawerModalHost>
  )
}

function RefreshingIcon({ color }: { color?: string }) {
  return <ActivityIndicator size="small" color={color} />
}
