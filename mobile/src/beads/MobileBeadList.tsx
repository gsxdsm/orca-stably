import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native'
import {
  BEAD_TABS,
  type BeadStatusSummary,
  type BeadSummary,
  type BeadTab,
  type BeadsRepoStatus
} from '../../../src/shared/beads/beads-types'
import { MobileSearchField } from '../components/controls/MobileSearchField'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { pressedStyle, radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadTabLabel } from './beads-labels'
import { beadsCommonStylesSheet } from './beads-styles'
import { MobileBeadRow } from './MobileBeadRow'
import { MobileBeadsEmptyState } from './MobileBeadsEmptyState'

type MobileBeadListProps = {
  hasRepos: boolean
  status: BeadsRepoStatus | null
  activeTab: BeadTab
  onSelectTab: (tab: BeadTab) => void
  searchQuery: string
  onChangeSearch: (query: string) => void
  items: BeadSummary[]
  selectedBeadId: string | null
  highlightSelected: boolean
  loading: boolean
  refreshing: boolean
  mutating: boolean
  error: string | null
  bottomInset: number
  onSelectBead: (beadId: string) => void
  onRefresh: () => void
  onRequestInitStealth: () => void
  onCreateBead: () => void
}

function tabCount(summary: BeadStatusSummary | null | undefined, tab: BeadTab): number | null {
  if (!summary) {
    return null
  }
  switch (tab) {
    case 'ready':
      return summary.ready
    case 'open':
      return summary.open
    case 'in_progress':
      return summary.inProgress
    case 'blocked':
      return summary.blocked
    case 'deferred':
      return summary.deferred
    case 'closed':
      return summary.closed
    case 'all':
      return summary.total
  }
}

export function MobileBeadList({
  hasRepos,
  status,
  activeTab,
  onSelectTab,
  searchQuery,
  onChangeSearch,
  items,
  selectedBeadId,
  highlightSelected,
  loading,
  refreshing,
  mutating,
  error,
  bottomInset,
  onSelectBead,
  onRefresh,
  onRequestInitStealth,
  onCreateBead
}: MobileBeadListProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)
  const initialized = status?.available && status?.initialized

  return (
    <View style={styles.container}>
      {initialized ? (
        <View style={styles.controls}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContent}
          >
            {BEAD_TABS.map((tab) => {
              const active = tab === activeTab
              const count = tabCount(status?.summary, tab)
              return (
                <Pressable
                  key={tab}
                  onPress={() => onSelectTab(tab)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.tabPill,
                    active && styles.tabPillActive,
                    pressed && pressedStyle
                  ]}
                >
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                    {beadTabLabel(t, tab)}
                  </Text>
                  {count !== null ? (
                    <Text style={[styles.tabCount, active && styles.tabCountActive]}>{count}</Text>
                  ) : null}
                </Pressable>
              )
            })}
          </ScrollView>
          <View style={styles.searchWrap}>
            <MobileSearchField
              value={searchQuery}
              onChangeText={onChangeSearch}
              placeholder={t('beads.list.searchPlaceholder', 'Search title, ID, label…')}
            />
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={common.errorBanner}>
          <Text style={common.errorBannerText} numberOfLines={3}>
            {error}
          </Text>
          <Pressable
            onPress={onRefresh}
            style={({ pressed }) => [common.retryButton, pressed && pressedStyle]}
          >
            <Text style={common.retryButtonText}>{t('beads.actions.retry', 'Retry')}</Text>
          </Pressable>
        </View>
      ) : null}

      {loading && items.length === 0 && !status ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
      ) : !initialized || items.length === 0 ? (
        <ScrollView
          contentContainerStyle={[styles.emptyScroll, { paddingBottom: bottomInset + spacing.xl }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textSecondary}
              colors={[colors.textSecondary]}
            />
          }
        >
          <MobileBeadsEmptyState
            hasRepos={hasRepos}
            status={status}
            activeTab={activeTab}
            searchQuery={searchQuery}
            mutating={mutating}
            onRetry={onRefresh}
            onRequestInitStealth={onRequestInitStealth}
            onClearSearch={() => onChangeSearch('')}
            onCreateBead={onCreateBead}
          />
        </ScrollView>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <MobileBeadRow
              bead={item}
              selected={highlightSelected && item.id === selectedBeadId}
              onPress={onSelectBead}
            />
          )}
          contentContainerStyle={{ paddingBottom: bottomInset + spacing.xl }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textSecondary}
              colors={[colors.textSecondary]}
            />
          }
        />
      )}
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: {
    flex: 1,
    backgroundColor: colors.bgBase
  },
  controls: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm
  },
  tabsContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs + 2
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xsm,
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised
  },
  tabPillActive: {
    backgroundColor: colors.textPrimary
  },
  tabLabel: {
    ...type.buttonCompact,
    color: colors.textSecondary
  },
  tabLabelActive: {
    color: colors.bgBase
  },
  tabCount: {
    ...type.meta,
    color: colors.textMuted
  },
  tabCountActive: {
    color: colors.bgBase,
    opacity: 0.8
  },
  searchWrap: {
    paddingHorizontal: spacing.lg
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  emptyScroll: {
    flexGrow: 1,
    justifyContent: 'center'
  }
}))
