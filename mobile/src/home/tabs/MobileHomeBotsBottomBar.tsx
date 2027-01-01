import { SlidersHorizontal } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { botSearchTextMatcher } from '../../../../src/shared/bots/sidebar/bot-sidebar-search'
import { BottomDrawer } from '../../components/bottom-drawer/BottomDrawer'
import { ListGroup, SectionHeader } from '../../components/list/ListGroup'
import { BottomSearchBar } from '../../components/nav-bar/BottomSearchBar'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { HomeBotFolder } from '../bots/home-bot-folders'
import type { HomeBotRow } from '../bots/home-bot-rows'

/** The rows a search leaves: its name, its computer's or its folder's matches as on desktop. */
export function filterHomeBotRows(
  rows: readonly HomeBotRow[],
  query: string,
  folders: readonly HomeBotFolder[]
): readonly HomeBotRow[] {
  if (query.trim() === '') {
    return rows
  }
  const found = botSearchTextMatcher(query, new Map())
  const inFoundFolder = new Set(
    folders.flatMap((folder) => (found(folder.name) ? folder.keys : []))
  )
  return rows.filter(
    (row) => found(row.title) || found(row.hostLabel) || inFoundFolder.has(row.key)
  )
}

/** The Bots tab's search and display options, above the tabs. */
export function MobileHomeBotsBottomBar(props: {
  query: string
  onQueryChange: (query: string) => void
  alwaysShowAllBots?: boolean
  onAlwaysShowAllBotsChange?: (next: boolean) => void
  onCoveredHeightChange: (height: number) => void
  placeholder?: string
}) {
  const t = useMobileTranslation()
  const themedStyles = useThemedStyles(themedStylesSheet)
  const [showFilters, setShowFilters] = useState(false)
  const displayOptions =
    props.alwaysShowAllBots !== undefined && props.onAlwaysShowAllBotsChange !== undefined
      ? { value: props.alwaysShowAllBots, onChange: props.onAlwaysShowAllBotsChange }
      : null
  return (
    <>
      <BottomSearchBar
        value={props.query}
        onChangeText={props.onQueryChange}
        placeholder={props.placeholder ?? t('home.bots.search', 'Search bots')}
        // The tab bar under it already keeps clear of the home indicator.
        bottomInset={0}
        grouped
        inColumn
        leading={
          displayOptions
            ? {
                icon: SlidersHorizontal,
                accessibilityLabel: t('agents.filterSheet.title', 'Filter'),
                onPress: () => setShowFilters(true)
              }
            : undefined
        }
        onCoveredHeightChange={props.onCoveredHeightChange}
      />
      {displayOptions ? (
        <BottomDrawer visible={showFilters} onClose={() => setShowFilters(false)}>
          <View style={styles.header}>
            <SheetHeader
              title={t('agents.filterSheet.title', 'Filter')}
              trailing={{
                label: t('agents.filterSheet.done', 'Done'),
                onPress: () => setShowFilters(false)
              }}
            />
          </View>
          <SectionHeader title={t('home.bots.displayHeading', 'Display')} first />
          <ListGroup>
            <SwitchRow
              label={t('home.bots.alwaysShowAll', 'Always show all bots')}
              value={displayOptions.value}
              onChange={displayOptions.onChange}
            />
          </ListGroup>
          <Text style={themedStyles.footer}>
            {t(
              'home.bots.alwaysShowAllDescription',
              'Show every bot across all machines without hiding quiet or folded bots.'
            )}
          </Text>
        </BottomDrawer>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({ header: { marginBottom: spacing.xs } })

const themedStylesSheet = themedStyleSheet((colors) => ({
  footer: {
    ...type.footnote,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs
  }
}))
