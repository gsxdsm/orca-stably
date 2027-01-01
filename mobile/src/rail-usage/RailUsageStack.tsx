import { useContext, useState } from 'react'
import {
  ScrollView,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent
} from 'react-native'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
import { BottomDrawerModalHost } from '../components/bottom-drawer/bottom-drawer-modal-host'
import { MobileEdgeFade } from '../components/list/MobileEdgeFade'
import type { UsageProviderKey } from '../composer-usage/agent-usage-provider'
import { useAccountsSnapshot } from '../composer-usage/accounts-snapshot-store'
import { ComposerUsageSheet } from '../composer-usage/ComposerUsageSheet'
import { useResetCountdownNow } from '../composer-usage/use-reset-countdown-now'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useHostClient } from '../transport/connection/host-client-hooks'
import {
  DUO_RAIL_CONTROL_SIZE,
  DUO_STATUS_COLUMN_SLACK_FOLDED,
  DUO_STATUS_COLUMN_SLACK_UNFOLDED,
  DUO_STATUS_FOCUS_ROW_MARGIN,
  DUO_STATUS_RING_DIAMETER,
  duoStatusGlyphMidX
} from '../layout/duo-status-row'
import { useReservedRegions } from '../layout/reserved-regions'
import { useSideRailStrip } from '../layout/side-rail'
import type { SideRailStrip } from '../layout/side-rail-strip'
import { RailBotItemsSheet } from './RailBotItemsSheet'
import { RailItemsButton } from './RailItemsButton'
import type { RailBotsSource } from './rail-bot-targets'
import { listRailUsage, railRingCenter } from './rail-usage-model'
import { RailUsageRing } from './RailUsageRing'
import { RailBandAtStripTopContext, RailUsageFadeColorContext } from './RailUsageSpan'
import { railRingStackFit } from './rail-ring-stack-fit'

/** The percent label below a ring hangs this far past its bottom edge (4.25pt, rounded up). */
const RING_LABEL_OVERHANG = 5
/** Extra gap below the solid circular Items button to match the blank descender under ring percent digits. */
const LEADING_VISUAL_SLACK = 3
const MIN_RING_GAP = 6
const CUT_FADE = spacing.sm

/** The rings in a rail of their own (a tablet's), sized for its larger screen. */
export const STANDALONE_RING_DIAMETER = 60
const COMPACT_RING_DIAMETER = 40
const COMPACT_ITEMS_SIZE = 40

type RailItemsControl = { visible: boolean; show: () => void }

/** The host's usage rings and Items button for the Duo side rail; empty until it reports a provider. */
export function HostRailUsageStack({
  hostId,
  bots,
  itemsControl
}: {
  hostId: string
  bots: RailBotsSource | null
  itemsControl: RailItemsControl
}): React.JSX.Element | null {
  const { client } = useHostClient(hostId)
  const snapshot = useAccountsSnapshot(client)
  return <RailUsageStack snapshot={snapshot} bots={bots} itemsControl={itemsControl} />
}

/** The rings' axis: the status glyph's, so each ring sits under it. */
function useRailRingCenter(strip: SideRailStrip | null): number {
  const { width, height } = useWindowDimensions()
  const { occlusions } = useReservedRegions()
  if (strip === null) {
    return 0
  }
  return railRingCenter({
    strip,
    windowWidth: width,
    glyphMidX: duoStatusGlyphMidX({ windowWidth: width, windowHeight: height, strip, occlusions })
  })
}

/** How far a stack at the strip's top rises into the column's slack: one gap plus margin under the dots. */
function useStatusColumnLift(atStripTop: boolean): number {
  const { hasFoldDivision } = useReservedRegions()
  if (!atStripTop) {
    return 0
  }
  const slack = hasFoldDivision ? DUO_STATUS_COLUMN_SLACK_UNFOLDED : DUO_STATUS_COLUMN_SLACK_FOLDED
  return slack - DUO_STATUS_FOCUS_ROW_MARGIN
}

/** A scrolling column of usage rings with an optional Items button above them; tapping a ring opens the usage sheet. */
export function RailUsageStack({
  itemsControl,
  snapshot,
  bots = null,
  layout = 'duo'
}: {
  itemsControl?: RailItemsControl
  snapshot: AccountsSnapshot | null
  /** Bots reachable from the Items button above the rings; omit to show rings only. */
  bots?: RailBotsSource | null
  layout?: 'duo' | 'tablet' | 'compact'
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const fadeColor = useContext(RailUsageFadeColorContext) ?? colors.bgBase
  const styles = useThemedStyles(stylesSheet)
  const usages = listRailUsage(snapshot)
  // Ticks at each ring's next label change, like the composer bar, so the two flip together.
  const now = useResetCountdownNow(
    usages.flatMap((usage) => usage.windows.flatMap((entry) => entry.window.resetsAt ?? []))
  )
  const [selected, setSelected] = useState<UsageProviderKey | null>(null)
  // Kept after close so the sheet slides out still showing what it showed.
  const [shown, setShown] = useState<UsageProviderKey | null>(null)
  const [itemsOpen, setItemsOpen] = useState(false)
  const [scrollFade, setScrollFade] = useState({ key: '', atBottom: false })
  const strip = useSideRailStrip()
  const center = useRailRingCenter(strip)
  // The band the rail gives the stack; a chat's composer can leave less than the whole column.
  const [room, setRoom] = useState<number | null>(null)
  const standalone = layout !== 'duo'
  const compact = layout === 'compact'
  // App-owned rails have no status column to rise into.
  const atStripTop = useContext(RailBandAtStripTopContext) && !standalone
  const lift = useStatusColumnLift(atStripTop)
  const hasItems = bots !== null
  const fit = railRingStackFit({
    count: standalone ? 0 : usages.length,
    room,
    ring: DUO_STATUS_RING_DIAMETER,
    overhang: RING_LABEL_OVERHANG,
    gap: COLUMN_GAP,
    minGap: MIN_RING_GAP,
    paddingTop: COLUMN_PADDING_TOP,
    paddingBottom: COLUMN_PADDING_BOTTOM,
    peek: CUT_FADE,
    leadingHeight: !standalone && hasItems ? DUO_STATUS_RING_DIAMETER + LEADING_VISUAL_SLACK : 0,
    tightenTop: !standalone && !atStripTop
  })
  const diameter = standalone
    ? compact
      ? COMPACT_RING_DIAMETER
      : STANDALONE_RING_DIAMETER
    : (fit.diameter ?? DUO_STATUS_RING_DIAMETER)
  if ((usages.length === 0 && !(compact && hasItems)) || (strip === null && !standalone)) {
    return null
  }
  const sheetUsage = usages.find((usage) => usage.provider === shown) ?? usages[0]
  const open = (provider: UsageProviderKey): void => {
    setShown(provider)
    setSelected(provider)
  }
  const fadeKey = `${fit.scrollable}:${usages.length}:${room ?? ''}`
  const showBottomFade = fit.scrollable && !(scrollFade.key === fadeKey && scrollFade.atBottom)
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent
    const atBottom =
      contentSize.height <= layoutMeasurement.height + 2 ||
      contentOffset.y + layoutMeasurement.height >= contentSize.height - 2
    setScrollFade((prev) =>
      prev.key === fadeKey && prev.atBottom === atBottom ? prev : { key: fadeKey, atBottom }
    )
  }
  return (
    <>
      <View
        style={[styles.scroll, standalone && styles.standaloneRoot, { marginTop: -lift }]}
        onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
      >
        {bots ? (
          <View
            style={[
              styles.leading,
              standalone
                ? styles.leadingStandalone
                : {
                    paddingLeft: center - DUO_STATUS_RING_DIAMETER / 2,
                    paddingTop: fit.paddingTop,
                    paddingBottom: fit.clearGap + LEADING_VISUAL_SLACK
                  }
            ]}
          >
            <RailItemsButton
              size={
                compact
                  ? COMPACT_ITEMS_SIZE
                  : standalone
                    ? DUO_RAIL_CONTROL_SIZE
                    : DUO_STATUS_RING_DIAMETER
              }
              needsYou={bots.needsYou}
              active={itemsControl?.visible ?? itemsOpen}
              onPress={itemsControl?.show ?? (() => setItemsOpen(true))}
            />
          </View>
        ) : null}
        <View style={styles.ringsWrap}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.column,
              hasItems && styles.columnAfterLeading,
              standalone
                ? styles.centered
                : {
                    paddingLeft: center - diameter / 2,
                    paddingTop: hasItems ? 0 : fit.paddingTop,
                    gap: fit.gap,
                    paddingBottom: fit.paddingBottom
                  }
            ]}
            showsVerticalScrollIndicator={false}
            onScroll={fit.scrollable ? onScroll : undefined}
            scrollEventThrottle={16}
            testID="rail-usage-stack"
          >
            {usages.map((usage) => (
              <RailUsageRing
                key={usage.provider}
                usage={usage}
                now={now}
                diameter={diameter}
                onPress={() => open(usage.provider)}
              />
            ))}
          </ScrollView>
          {showBottomFade ? (
            <View style={styles.cut} pointerEvents="none">
              <MobileEdgeFade edge="bottom" size={CUT_FADE} color={fadeColor} />
            </View>
          ) : null}
        </View>
      </View>
      {sheetUsage ? (
        <BottomDrawerModalHost>
          <ComposerUsageSheet
            visible={selected !== null}
            onClose={() => setSelected(null)}
            usage={sheetUsage}
            snapshot={snapshot}
          />
        </BottomDrawerModalHost>
      ) : null}
      {bots ? (
        <RailBotItemsSheet
          visible={itemsOpen}
          onClose={() => setItemsOpen(false)}
          bots={itemsControl ? null : bots}
        />
      ) : null}
    </>
  )
}

const COLUMN_GAP = spacing.md
const COLUMN_PADDING_TOP = spacing.md
const COLUMN_PADDING_BOTTOM = spacing.lg

const stylesSheet = themedStyleSheet(() => ({
  scroll: {
    flex: 1
  },
  standaloneRoot: {
    alignSelf: 'stretch'
  },
  leading: {
    alignItems: 'flex-start'
  },
  leadingStandalone: {
    alignItems: 'center',
    paddingTop: COLUMN_PADDING_TOP,
    paddingBottom: COLUMN_GAP
  },
  ringsWrap: {
    flex: 1
  },
  // Every ring starts at the same inset, so all share the status glyph's axis; the padding is set inline.
  column: {
    alignItems: 'flex-start',
    paddingTop: COLUMN_PADDING_TOP
  },
  columnAfterLeading: {
    paddingTop: 0
  },
  centered: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingBottom: COLUMN_PADDING_BOTTOM
  },
  cut: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: CUT_FADE
  }
}))
