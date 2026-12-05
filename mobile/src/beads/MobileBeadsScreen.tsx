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
import type { PickerOption } from '../components/sheets/PickerModal'
import { loadHosts, peekHosts } from '../host-catalog/host-store'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useFoldSplit } from '../layout/use-fold-split'
import { firstParam } from '../navigation/route-param-reader'
import { useBackClaim } from '../navigation/use-back-claim'
import { useRouteHandoff } from '../navigation/route-handoff'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useForceReconnect, useHostClient } from '../transport/connection/host-client-hooks'
import { beadsCommonStylesSheet } from './beads-styles'
import { MobileBeadDetail } from './MobileBeadDetail'
import { MobileBeadList } from './MobileBeadList'
import { MobileBeadsSheets } from './MobileBeadsSheets'
import { useMobileBeads } from './use-mobile-beads'

const SPLIT_MIN_WIDTH = 680

export function MobileBeadsScreen() {
  const t = useMobileTranslation()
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
        subtitle: repo.hasBeads
          ? t('beads.screen.repoInitialized', 'Beads initialized')
          : repo.path,
        renderIcon: () =>
          repo.hasBeads ? (
            <CircleDot size={16} color={colors.statusGreen} />
          ) : (
            <FolderGit2 size={16} color={colors.textMuted} />
          )
      })),
    [beads.repos, colors.statusGreen, colors.textMuted, t]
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
        showToast(t('beads.toast.statusUpdated', 'Status updated'))
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast, t]
  )

  const handleQuickPriority = useCallback(
    async (priority: BeadPriority) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.updateBead({ id: beads.selectedBeadId, priority })
        showToast(t('beads.toast.priorityUpdated', 'Priority updated'))
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast, t]
  )

  const handleReopen = useCallback(async () => {
    if (!beads.selectedBeadId) {
      return
    }
    try {
      await beads.reopenBead(beads.selectedBeadId)
      showToast(t('beads.toast.beadReopened', 'Bead reopened'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err))
    }
  }, [beads, showToast, t])

  const handleAddComment = useCallback(
    async (text: string) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.addComment(beads.selectedBeadId, text)
        showToast(t('beads.toast.commentAdded', 'Comment added'))
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast, t]
  )

  const handleAddBlocker = useCallback(
    async (dependsOnId: string) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.addDependency(beads.selectedBeadId, dependsOnId, 'blocks')
        showToast(t('beads.toast.blockedBy', 'Blocked by {{id}}', { id: dependsOnId }))
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast, t]
  )

  const handleRemoveBlocker = useCallback(
    async (dependsOnId: string) => {
      if (!beads.selectedBeadId) {
        return
      }
      try {
        await beads.removeDependency(beads.selectedBeadId, dependsOnId)
        showToast(t('beads.toast.removedBlocker', 'Removed blocker {{id}}', { id: dependsOnId }))
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err))
      }
    },
    [beads, showToast, t]
  )

  const handleConfirmInitStealth = useCallback(async () => {
    try {
      await beads.initStealth()
      showToast(t('beads.toast.initializedStealth', 'Beads initialized (stealth)'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err))
    }
  }, [beads, showToast, t])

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
      title={t('beads.screen.title', 'Beads')}
      subtitle={
        beads.selectedRepo?.name ??
        (hostName || t('beads.screen.selectRepository', 'Select repository'))
      }
      onPress={() => setRepoPickerOpen(true)}
      accessibilityLabel={t('beads.screen.switchRepositoryAccessibilityLabel', 'Switch repository')}
    />
  ) : undefined

  const navTrailing = (
    <>
      {initialized ? (
        <NavBarButton
          icon={Plus}
          accessibilityLabel={t('beads.actions.newBead', 'New bead')}
          onPress={() => setCreateOpen(true)}
          disabled={!beads.connected}
        />
      ) : null}
      <NavBarButton
        icon={beads.refreshing ? RefreshingIcon : RefreshCw}
        accessibilityLabel={t('beads.screen.refreshAccessibilityLabel', 'Refresh beads')}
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
              accessibilityLabel={
                showingCompactDetail
                  ? t('beads.screen.backToListAccessibilityLabel', 'Back to list')
                  : t('beads.screen.backAccessibilityLabel', 'Back')
              }
              onPress={handleBack}
            />
          }
          title={
            showingCompactDetail
              ? (beads.selectedBeadId ?? t('beads.screen.detailFallbackTitle', 'Bead'))
              : t('beads.screen.title', 'Beads')
          }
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
              title={
                hostName
                  ? t('beads.screen.connectingTo', 'Connecting to {{host}}…', { host: hostName })
                  : t('beads.screen.connecting', 'Connecting…')
              }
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

      <MobileBeadsSheets
        hostName={hostName}
        repoCount={beads.repos.length}
        repoOptions={repoOptions}
        selectedRepoId={beads.selectedRepoId}
        selectedBeadId={beads.selectedBeadId}
        selectedBeadDetail={beads.selectedBeadDetail}
        repoPickerOpen={repoPickerOpen}
        initConfirmOpen={initConfirmOpen}
        createOpen={createOpen}
        editOpen={editOpen}
        closeOpen={closeOpen}
        onCloseRepoPicker={() => setRepoPickerOpen(false)}
        onSelectRepo={beads.selectRepo}
        onConfirmInitStealth={() => void handleConfirmInitStealth()}
        onCancelInitConfirm={() => setInitConfirmOpen(false)}
        onCloseCreate={() => setCreateOpen(false)}
        onCreateBead={async (input) => {
          await beads.createBead(input)
          showToast(t('beads.toast.beadCreated', 'Bead created'))
        }}
        onCloseEdit={() => setEditOpen(false)}
        onSaveBead={async (input) => {
          await beads.updateBead(input)
          showToast(t('beads.toast.beadUpdated', 'Bead updated'))
        }}
        onCloseCloseModal={() => setCloseOpen(false)}
        onConfirmCloseBead={async (reason) => {
          if (!beads.selectedBeadId) {
            return
          }
          await beads.closeBead(beads.selectedBeadId, reason)
          showToast(t('beads.toast.beadClosed', 'Bead closed'))
        }}
      />
    </BottomDrawerModalHost>
  )
}

function RefreshingIcon({ color }: { color?: string }) {
  return <ActivityIndicator size="small" color={color} />
}
