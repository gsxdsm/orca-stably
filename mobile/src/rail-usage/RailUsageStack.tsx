import { useContext, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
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
import { railRingCenter } from './rail-usage-model'
import { RailBandAtStripTopContext } from './RailUsageSpan'
import { railRingStackFit } from './rail-ring-stack-fit'

/** The percent label below a ring hangs this far past its bottom edge (4.25pt, rounded up). */
const RING_LABEL_OVERHANG = 5
/** Extra gap below the solid circular Items button to match the blank descender under ring percent digits. */
const LEADING_VISUAL_SLACK = 3
const MIN_RING_GAP = 6
const CUT_FADE = spacing.sm

/** The rings in a rail of their own (a tablet's), sized for its larger screen. */
export const STANDALONE_RING_DIAMETER = 60
const COMPACT_ITEMS_SIZE = 40

type RailItemsControl = { visible: boolean; show: () => void }

/** The host's rail stack (Items button only; quota/usage side rail rings are disabled). */
export function HostRailUsageStack({
  hostId: _hostId,
  bots,
  itemsControl
}: {
  hostId: string
  bots: RailBotsSource | null
  itemsControl: RailItemsControl
}): React.JSX.Element | null {
  return <RailUsageStack snapshot={null} bots={bots} itemsControl={itemsControl} />
}

/** The rail items axis: the status glyph's, so the Items button sits under it. */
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

/** Renders the optional Items button on the Duo side rail; quota/usage side rail rings are turned off. */
export function RailUsageStack({
  itemsControl,
  snapshot: _snapshot,
  bots = null,
  layout = 'duo'
}: {
  itemsControl?: RailItemsControl
  snapshot: AccountsSnapshot | null
  /** Bots reachable from the Items button on the rail; omit to render nothing. */
  bots?: RailBotsSource | null
  layout?: 'duo' | 'tablet' | 'compact'
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const [itemsOpen, setItemsOpen] = useState(false)
  const strip = useSideRailStrip()
  const center = useRailRingCenter(strip)
  const [room, setRoom] = useState<number | null>(null)
  const standalone = layout !== 'duo'
  const compact = layout === 'compact'
  // App-owned rails have no status column to rise into.
  const atStripTop = useContext(RailBandAtStripTopContext) && !standalone
  const lift = useStatusColumnLift(atStripTop)
  const hasItems = bots !== null
  const fit = railRingStackFit({
    count: 0,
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
  if (!hasItems || (strip === null && !standalone)) {
    return null
  }
  return (
    <>
      <View
        style={[styles.scroll, standalone && styles.standaloneRoot, { marginTop: -lift }]}
        onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
      >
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
      </View>
      <RailBotItemsSheet
        visible={itemsOpen}
        onClose={() => setItemsOpen(false)}
        bots={itemsControl ? null : bots}
      />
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
  }
}))
