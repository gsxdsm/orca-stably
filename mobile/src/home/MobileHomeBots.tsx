import { memo, useMemo, type ReactNode } from 'react'
import { View } from 'react-native'
import { useAlwaysShowAllBots } from '../bots/always-show-all-bots-preference'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { HomeBotRow } from './bots/home-bot-rows'
import { BOT_ROWS_SHOWN, visibleHomeBotRows } from './bots/home-bots-visibility'
import { MobileHomeBotRows, spansComputers } from './bots/MobileHomeBotRow'
import { homeListStylesSheet } from './home-list-styles'
import { MobileHomeSectionHeading } from './MobileHomeSectionHeading'
import { useThemedStyles } from '../theme/themed-styles'

/** Feed's first section: the bots that need you, then the most recent; hidden when none can be listed. */
export const MobileHomeBots = memo(function MobileHomeBots(props: {
  rows: readonly HomeBotRow[]
  onOpen: (row: HomeBotRow, paneKey?: string) => void
  onSeeAll: () => void
  /** A computer's first listing is still out: the heading shows only the last known total, never a partial one. */
  pending?: boolean
  lastTotal?: number
  /** Stands in for the rows not in yet; a card of its own when no row is. */
  placeholder?: ReactNode
  /** Overrides the device preference (primarily for tests). */
  alwaysShowAllBots?: boolean
}) {
  const t = useMobileTranslation()
  const homeListStyles = useThemedStyles(homeListStylesSheet)
  const storedAlwaysShowAll = useAlwaysShowAllBots()
  const alwaysShowAllBots = props.alwaysShowAllBots ?? storedAlwaysShowAll
  const shown = useMemo(
    () => visibleHomeBotRows(props.rows, alwaysShowAllBots),
    [alwaysShowAllBots, props.rows]
  )
  const multiMachine = useMemo(() => spansComputers(props.rows), [props.rows])
  const named = useMemo(
    () => (multiMachine ? new Set(shown.map((row) => row.key)) : undefined),
    [multiMachine, shown]
  )
  const total = props.rows.length
  if (total === 0 && !props.placeholder) {
    return null
  }
  const count = !props.pending
    ? total
    : props.lastTotal !== undefined && props.lastTotal >= total
      ? props.lastTotal
      : undefined
  const more = !alwaysShowAllBots && !props.pending && total > BOT_ROWS_SHOWN
  return (
    <>
      <MobileHomeSectionHeading
        flush
        title={t('bots.section.title', 'Bots')}
        count={count}
        aside={more ? t('home.bots.seeAll', 'See all bots') : undefined}
        onAsidePress={more ? props.onSeeAll : undefined}
        first
      />
      {total === 0 ? (
        props.placeholder
      ) : (
        <View style={homeListStyles.group}>
          <MobileHomeBotRows rows={shown} grouped nameComputer={named} onOpen={props.onOpen} />
          {props.placeholder}
        </View>
      )}
    </>
  )
})
