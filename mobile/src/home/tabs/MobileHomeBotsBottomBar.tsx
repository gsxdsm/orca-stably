import { SlidersHorizontal } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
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

/** The rows a search leaves: its name, its computer's or its folder's has the words typed. */
export function filterHomeBotRows(
  rows: readonly HomeBotRow[],
  query: string,
  folders: readonly HomeBotFolder[]
): readonly HomeBotRow[] {
  const words = query.trim().toLowerCase()
  if (words === '') {
    return rows
  }
  const inFoundFolder = new Set(
    folders.flatMap((folder) => (folder.name.toLowerCase().includes(words) ? folder.keys : []))
  )
  return rows.filter(
    (row) =>
      row.title.toLowerCase().includes(words) ||
      row.hostLabel.toLowerCase().includes(words) ||
      inFoundFolder.has(row.key)
  )
}

/** The Bots tab's search and display options, above the tabs. */
export function MobileHomeBotsBottomBar(props: {
  query: string
  onQueryChange: (query: string) => void
  alwaysShowAllBots: boolean
  onAlwaysShowAllBotsChange: (next: boolean) => void
  onCoveredHeightChange: (height: number) => void
}) {
  const t = useMobileTranslation()
  const themedStyles = useThemedStyles(themedStylesSheet)
  const [showFilters, setShowFilters] = useState(false)
  return (
    <>
      <BottomSearchBar
        value={props.query}
        onChangeText={props.onQueryChange}
        placeholder={t('home.bots.search', 'Search bots')}
        // The tab bar under it already keeps clear of the home indicator.
        bottomInset={0}
        grouped
        leading={{
          icon: SlidersHorizontal,
          accessibilityLabel: t('agents.filterSheet.title', 'Filter'),
          onPress: () => setShowFilters(true)
        }}
        onCoveredHeightChange={props.onCoveredHeightChange}
      />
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
            value={props.alwaysShowAllBots}
            onChange={props.onAlwaysShowAllBotsChange}
          />
        </ListGroup>
        <Text style={themedStyles.footer}>
          {t(
            'home.bots.alwaysShowAllDescription',
            'Show every bot across all machines without hiding quiet or folded bots.'
          )}
        </Text>
      </BottomDrawer>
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
