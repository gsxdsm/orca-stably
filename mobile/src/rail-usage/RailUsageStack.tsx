import { useContext, useState } from 'react'
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
import { BottomDrawerModalHost } from '../components/bottom-drawer/bottom-drawer-modal-host'
import type { UsageProviderKey } from '../composer-usage/agent-usage-provider'
import { useAccountsSnapshot } from '../composer-usage/accounts-snapshot-store'
import { ComposerUsageSheet } from '../composer-usage/ComposerUsageSheet'
import { useResetCountdownNow } from '../composer-usage/use-reset-countdown-now'
import { feedback, radii, spacing, typography } from '../theme/mobile-theme'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useHostClient } from '../transport/connection/host-client-hooks'
import {
  DUO_RAIL_CONTROL_SIZE,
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
import {
  DUO_ITEMS_VISUAL_SLACK,
  DUO_RING_LABEL_OVERHANG,
  DUO_USAGE_OVERFLOW_HEIGHT,
  DuoRailUsageColumn
} from './DuoRailUsageColumn'
import { RailUsageBandContext } from './RailUsageSpan'
import { railRingStackFit } from './rail-ring-stack-fit'

const MIN_RING_DIAMETER = Math.ceil(DUO_STATUS_RING_DIAMETER * 0.75)
const MIN_RING_GAP = 6
/**
 * How far the reported status column runs below the Wi-Fi ring's page dots (iOS 27.1 simulator).
 * iOS reports no frame for what the column draws, so these are calibrated, not measured.
 */
const STATUS_COLUMN_SLACK_FOLDED = 23
const STATUS_COLUMN_SLACK_UNFOLDED = 26
/**
 * Kept below the dots on top of the column gap: a Focus icon above the clock pushes the
 * dots ~10pt into the slack, leaving the same gap as between rings.
 */
const FOCUS_ROW_MARGIN = 13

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
  const slack = hasFoldDivision ? STATUS_COLUMN_SLACK_UNFOLDED : STATUS_COLUMN_SLACK_FOLDED
  return slack - FOCUS_ROW_MARGIN
}

/** Usage rings with an optional Items button above them; tapping a ring opens the usage sheet. */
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
  const t = useMobileTranslation()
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
  const strip = useSideRailStrip()
  const center = useRailRingCenter(strip)
  const band = useContext(RailUsageBandContext)
  const { height } = useWindowDimensions()
  const standalone = layout !== 'duo'
  const compact = layout === 'compact'
  const atStripTop = !standalone && (band?.atStripTop ?? true)
  const lift = useStatusColumnLift(atStripTop)
  if ((usages.length === 0 && !(compact && bots)) || (strip === null && !standalone)) {
    return null
  }
  const room = (band?.height ?? (strip ? height - strip.top - strip.bottom : 0)) + lift
  const fit = railRingStackFit({
    count: usages.length,
    room,
    ring: DUO_STATUS_RING_DIAMETER,
    minRing: MIN_RING_DIAMETER,
    overhang: DUO_RING_LABEL_OVERHANG,
    gap: COLUMN_GAP,
    minGap: MIN_RING_GAP,
    paddingTop: COLUMN_PADDING_TOP,
    paddingBottom: COLUMN_PADDING_BOTTOM,
    itemsSlack: DUO_ITEMS_VISUAL_SLACK,
    hasItems: bots !== null,
    hasJumpButtons: band?.hasJumpButtons ?? false,
    overflowHeight: DUO_USAGE_OVERFLOW_HEIGHT,
    tightenTop: !atStripTop
  })
  const diameter = compact ? COMPACT_RING_DIAMETER : STANDALONE_RING_DIAMETER
  const sheetUsage = usages.find((usage) => usage.provider === shown) ?? usages[0]
  const open = (provider: UsageProviderKey): void => {
    setShown(provider)
    setSelected(provider)
  }
  const items = bots ? (
    <RailItemsButton
      size={
        compact ? COMPACT_ITEMS_SIZE : standalone ? DUO_RAIL_CONTROL_SIZE : DUO_STATUS_RING_DIAMETER
      }
      needsYou={bots.needsYou}
      active={itemsControl?.visible ?? itemsOpen}
      onPress={itemsControl?.show ?? (() => setItemsOpen(true))}
    />
  ) : null
  const more = usages[fit.visibleCount]
  const hiddenCount = usages.length - fit.visibleCount
  const rings = (standalone ? usages : usages.slice(0, fit.visibleCount)).map((usage) => (
    <RailUsageRing
      key={usage.provider}
      usage={usage}
      now={now}
      diameter={standalone ? diameter : undefined}
      onPress={() => open(usage.provider)}
    />
  ))
  return (
    <>
      {standalone ? (
        <View style={styles.standaloneRoot}>
          {items ? <View style={styles.leadingStandalone}>{items}</View> : null}
          <ScrollView
            style={styles.fill}
            contentContainerStyle={[styles.centered, !items && styles.columnTop]}
            showsVerticalScrollIndicator={false}
            testID="rail-usage-stack"
          >
            {rings}
          </ScrollView>
        </View>
      ) : (
        <View
          style={[styles.fill, { marginTop: -lift }]}
          pointerEvents="box-none"
          testID="rail-usage-stack"
        >
          <DuoRailUsageColumn
            center={center}
            room={room}
            fit={fit}
            items={items}
            rings={rings}
            overflow={
              more ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    'composerUsage.sheet.moreProviders',
                    'Show more usage providers'
                  )}
                  onPress={() => open(more.provider)}
                  hitSlop={spacing.xs}
                  style={({ pressed }) => [styles.overflow, pressed && styles.pressed]}
                  testID="rail-usage-overflow"
                >
                  <Text
                    style={styles.overflowText}
                    allowFontScaling={false}
                  >{`+${hiddenCount}`}</Text>
                </Pressable>
              ) : null
            }
          />
        </View>
      )}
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

const stylesSheet = themedStyleSheet((colors) => ({
  fill: { flex: 1 },
  standaloneRoot: {
    flex: 1,
    alignSelf: 'stretch'
  },
  leadingStandalone: {
    alignItems: 'center',
    paddingTop: COLUMN_PADDING_TOP,
    paddingBottom: COLUMN_GAP
  },
  columnTop: { paddingTop: COLUMN_PADDING_TOP },
  centered: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingBottom: COLUMN_PADDING_BOTTOM
  },
  overflow: {
    height: DUO_USAGE_OVERFLOW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.bgRaised
  },
  overflowText: {
    color: colors.textPrimary,
    fontSize: typography.metaSize,
    fontWeight: '600'
  },
  pressed: { opacity: feedback.pressedOpacity }
}))
