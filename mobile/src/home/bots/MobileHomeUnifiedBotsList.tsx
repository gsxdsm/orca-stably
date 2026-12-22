import { useMemo } from 'react'
import { View } from 'react-native'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'
import type { HomeBotRow } from './home-bot-rows'
import { MobileHomeBotRows, spansComputers, type HomeBotAskLine } from './MobileHomeBotRow'

/** Unified globally-sorted Bots tab list with Needs-you section and multi-machine badges. */
export function MobileHomeUnifiedBotsList(props: {
  rows: readonly HomeBotRow[]
  listedRows: readonly HomeBotRow[]
  narrowed: boolean
  asks: ReadonlyMap<string, HomeBotAskLine>
  askCount: number
  askingBotIds: ReadonlySet<string>
  underInvites: boolean
  onOpen: (row: HomeBotRow, paneKey?: string) => void
}) {
  const t = useMobileTranslation()
  const list = useThemedStyles(homeListStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const { rows, listedRows, narrowed, asks, askCount, askingBotIds, underInvites, onOpen } = props
  // Show machine badges on every non-shared bot when bots span multiple machines, keeping one global sort order.
  const multiMachine = useMemo(() => spansComputers(listedRows), [listedRows])
  const named = useMemo(
    () => (multiMachine ? new Set(rows.map((row) => row.key)) : undefined),
    [multiMachine, rows]
  )
  const { askingRows, otherRows } = useMemo(() => {
    const asking = [...asks.keys()].flatMap((key) => listedRows.filter((row) => row.key === key))
    const rest = listedRows.filter((row) => !asks.has(row.key))
    return { askingRows: asking, otherRows: rest }
  }, [listedRows, asks])
  if (rows.length === 0) {
    return null
  }
  if (narrowed) {
    return (
      <View style={[list.group, styles.onlyGroup]}>
        <MobileHomeBotRows
          rows={rows}
          grouped
          nameComputer={named}
          asks={asks}
          askingBotIds={askingBotIds}
          onOpen={onOpen}
        />
      </View>
    )
  }
  return (
    <>
      {askingRows.length > 0 ? (
        <>
          <MobileHomeSectionHeading
            flush
            prominent
            title={t('agents.sections.needsYou', 'Needs you')}
            badge={{
              count: askCount,
              label:
                askCount === 1
                  ? t('agents.sections.needYouCount_one', '{{count}} needs you', { count: 1 })
                  : t('agents.sections.needYouCount_other', '{{count}} need you', {
                      count: askCount
                    })
            }}
            first={!underInvites}
          />
          <View style={list.group}>
            <MobileHomeBotRows
              rows={askingRows}
              grouped
              nameComputer={named}
              asks={asks}
              askingBotIds={askingBotIds}
              onOpen={onOpen}
            />
          </View>
        </>
      ) : null}
      {otherRows.length > 0 ? (
        <>
          {askingRows.length > 0 || underInvites ? (
            <MobileHomeSectionHeading
              flush
              prominent
              title={t('home.bots.allBots', 'All bots')}
              first={false}
            />
          ) : null}
          <View style={[list.group, askingRows.length === 0 && !underInvites && styles.onlyGroup]}>
            <MobileHomeBotRows
              rows={otherRows}
              grouped
              nameComputer={named}
              askingBotIds={askingBotIds}
              onOpen={onOpen}
            />
          </View>
        </>
      ) : null}
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  onlyGroup: { marginTop: spacing.sm }
}))
