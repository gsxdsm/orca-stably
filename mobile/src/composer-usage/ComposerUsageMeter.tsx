import { useContext, useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import {
  composerInputStylesSheet,
  MESSAGE_PADDING_HORIZONTAL
} from '../components/composer-input/composer-input-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useKeyboardPersistingTaps } from '../platform/keyboard/keyboard-persisting-taps'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
import { radii, spacing, typography } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useAccountsSnapshot } from './accounts-snapshot-store'
import {
  formatUsageWindowLength,
  pickComposerUsageWindow,
  selectAgentUsage,
  usageProviderForAgent,
  USAGE_PROVIDER_NAMES,
  type AgentUsage
} from './agent-usage-provider'
import {
  ComposerUsageClientContext,
  ComposerUsageTabAgentContext
} from './composer-usage-client-context'
import { useComposerUsageDisplay } from './composer-usage-display-preference'
import {
  composerUsageMeterReadout,
  type ComposerUsageMeterReadout
} from './composer-usage-meter-readout'
import { useComposerUsagePosition } from './composer-usage-position-preference'
import { useComposerUsageWindow } from './composer-usage-window-preference'
import { ComposerUsageSheet } from './ComposerUsageSheet'
import { useComposerUsageSheetOpener } from './ComposerUsageSheetHost'
import { composerUsageWideMeterLayout } from './composer-usage-wide-meter'
import { ComposerUsageTrack, TRACK_MIN_WIDTH } from './ComposerUsageTrack'
import {
  COMPOSER_USAGE_WIDE_GAP,
  ComposerUsageWideMeasure,
  ComposerUsageWideMeter
} from './ComposerUsageWideMeter'
import { usageWindowPaceColor } from './usage-pace-color'
import { useUsagePaceColorThresholds } from './usage-pace-color-preference'
import { usageResetLabel } from './usage-reset-label'
import { useResetCountdownNow } from './use-reset-countdown-now'
import { usagePaceMarkerPercent } from './usage-window-pace'

type Props = {
  agent: string | null | undefined
}

type Reading = {
  usage: AgentUsage
  snapshot: AccountsSnapshot
  readout: ComposerUsageMeterReadout
  /** The bar's fill, by pace like the rail rings and the pop-up. */
  color: string
  /** Where an even burn would put the fill; null when the reset time is unknown. */
  paceMarkerPercent: number | null
  length: string
  /** Time left until reset ("3d 2h"), and its largest unit alone ("3d") for a tight row. */
  resetsIn: string
  resetsInCompact: string
  provider: string
  percentLabel: string
  accessibilityLabel: string
}

function useComposerUsageReading(agent: string | null | undefined): Reading | null {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const client = useContext(ComposerUsageClientContext)
  // Before a hook status names the agent, the host's own identification of the tab still does.
  const tabAgent = useContext(ComposerUsageTabAgentContext)
  const usageAgent = agent ?? tabAgent
  // Agentless tabs never open the accounts stream.
  const snapshot = useAccountsSnapshot(usageProviderForAgent(usageAgent) ? client : null)
  const choice = useComposerUsageWindow()
  const display = useComposerUsageDisplay()
  const thresholds = useUsagePaceColorThresholds()
  const usage = selectAgentUsage(snapshot, usageAgent)
  const now = useResetCountdownNow(usage?.windows.flatMap((e) => e.window.resetsAt ?? []) ?? [])
  // A missing chosen window (no 5-hour limit on the plan) falls back to the one the provider reports.
  const entry = usage ? pickComposerUsageWindow(usage.windows, choice) : null
  if (!snapshot || !usage || !entry) {
    return null
  }
  const readout = composerUsageMeterReadout(entry.window.usedPercent, display)
  const length = formatUsageWindowLength(entry.window.windowMinutes)
  const provider = USAGE_PROVIDER_NAMES[usage.provider]
  const vars = { provider, window: length, percent: readout.shown }
  const remaining = display === 'remaining'
  return {
    usage,
    snapshot,
    readout,
    color: usageWindowPaceColor(entry.window, now, thresholds, colors),
    paceMarkerPercent: usagePaceMarkerPercent(entry.window, now, display),
    length,
    resetsIn: usageResetLabel(entry.window, now),
    resetsInCompact: usageResetLabel(entry.window, now, 'compact'),
    provider,
    percentLabel: remaining
      ? t('composerUsage.meter.left', '{{percent}}% left', { percent: readout.shown })
      : `${readout.shown}%`,
    accessibilityLabel: remaining
      ? t(
          'composerUsage.meter.labelRemaining',
          '{{provider}} {{window}} usage: {{percent}}% left. Show details',
          vars
        )
      : t(
          'composerUsage.meter.label',
          '{{provider}} {{window}} usage: {{percent}}% used. Show details',
          vars
        )
  }
}

/** The composer action row's flexible gap, with the compact usage meter centered in it unless it sits above. */
export function ComposerUsageSlot({ agent }: Props): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const position = useComposerUsagePosition()
  const [room, setRoom] = useState<number | null>(null)
  // The full meter's width, whatever part of it shows, so the row never re-splits as parts drop.
  const [basis, setBasis] = useState<number | null>(null)
  if (position === 'above') {
    return <View style={[{ flex: 1 }, styles.emptySlot]} />
  }
  return (
    <View
      style={[{ flex: 1 }, styles.slot, basis !== null && { flexBasis: basis }]}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
    >
      <ComposerUsageMeter agent={agent} room={room} onFullWidth={setBasis} />
    </View>
  )
}

/** Time-to-reset label and percent over a full-width bar: narrow enough to leave the model pill its name. */
export function ComposerUsageMeter({
  agent,
  room = null,
  onFullWidth
}: Props & {
  /** The slot's width: short of the full meter, the reset label shortens, then it and the meter drop. */
  room?: number | null
  onFullWidth?: (width: number | null) => void
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const composerInputStyles = useThemedStyles(composerInputStylesSheet)
  // Keep focus in the composer field so the idle-collapsible pill does not unmount the bar mid-tap.
  const keepsFocus = useKeyboardPersistingTaps('always')
  const reading = useComposerUsageReading(agent)
  const sheet = useComposerUsageSheetOpener(reading?.usage ?? null, reading?.snapshot ?? null)
  // The labels' own widths, measured off the row, so a dropped label still reports its need.
  const [resetWidth, setResetWidth] = useState<number | null>(null)
  const [compactWidth, setCompactWidth] = useState<number | null>(null)
  const [percentWidth, setPercentWidth] = useState<number | null>(null)
  const [wideResetWidth, setWideResetWidth] = useState<number | null>(null)
  const [widePercentWidth, setWidePercentWidth] = useState<number | null>(null)
  // A wide row uses the one-line meter; a narrow row keeps the stacked meter.
  const wide = reading
    ? composerUsageWideMeterLayout({
        room,
        fullLabelWidth: wideResetWidth,
        percentWidth: widePercentWidth,
        gap: COMPOSER_USAGE_WIDE_GAP
      })
    : null
  const fullWidth = wide
    ? wide.width
    : reading && resetWidth !== null && percentWidth !== null
      ? composerUsageMeterWidth(resetWidth + LABEL_GAP + TRACK_MIN_WIDTH, percentWidth)
      : null
  useEffect(() => onFullWidth?.(fullWidth), [fullWidth, onFullWidth])
  if (!reading) {
    return null
  }
  const fit = composerUsageMeterFit(room, resetWidth, compactWidth, percentWidth)
  return (
    <>
      {wide !== null ? (
        <ComposerUsageWideMeter
          layout={wide}
          accessibilityLabel={reading.accessibilityLabel}
          resetsIn={reading.resetsIn}
          resetsInCompact={reading.resetsInCompact}
          percentLabel={reading.percentLabel}
          readout={reading.readout}
          color={reading.color}
          paceMarkerPercent={reading.paceMarkerPercent}
          onPress={sheet.open}
        />
      ) : fit.meter ? (
        <Pressable
          ref={keepsFocus}
          accessibilityRole="button"
          accessibilityLabel={reading.accessibilityLabel}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          onPress={sheet.open}
          style={({ pressed }) => [styles.meter, pressed && composerInputStyles.pressed]}
          testID="composer-usage-meter"
        >
          <Text style={[styles.text, styles.percent]} numberOfLines={1}>
            {reading.percentLabel}
          </Text>
          <View style={styles.barLine}>
            {fit.label ? (
              <Text style={[styles.text, styles.window]} numberOfLines={1}>
                {fit.label === 'full' ? reading.resetsIn : reading.resetsInCompact}
              </Text>
            ) : null}
            <ComposerUsageTrack readout={reading.readout} color={reading.color} />
          </View>
        </Pressable>
      ) : null}
      <View
        style={styles.measure}
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text
          style={styles.text}
          onLayout={(event) => setResetWidth(event.nativeEvent.layout.width)}
        >
          {reading.resetsIn}
        </Text>
        <Text
          style={styles.text}
          onLayout={(event) => setCompactWidth(event.nativeEvent.layout.width)}
        >
          {reading.resetsInCompact}
        </Text>
        <Text
          style={styles.text}
          onLayout={(event) => setPercentWidth(event.nativeEvent.layout.width)}
        >
          {reading.percentLabel}
        </Text>
        <ComposerUsageWideMeasure
          resetsIn={reading.resetsIn}
          percentLabel={reading.percentLabel}
          onResetWidth={setWideResetWidth}
          onPercentWidth={setWidePercentWidth}
        />
      </View>
      {sheet.inlineSheet}
    </>
  )
}

/** The meter as one full-width line over the composer text, when the owner moves it out of the controls row. */
export function ComposerUsageStrip({
  agent,
  spanSideStrip = false
}: Props & {
  /** The pop-up spans the Duo side strip, as this composer does. */
  spanSideStrip?: boolean
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const composerInputStyles = useThemedStyles(composerInputStylesSheet)
  const keepsFocus = useKeyboardPersistingTaps('always')
  const position = useComposerUsagePosition()
  const reading = useComposerUsageReading(agent)
  const sheet = useComposerUsageSheetOpener(reading?.usage ?? null, reading?.snapshot ?? null)
  // The hosted opener cannot carry spanSideStrip, so a spanning strip owns its pop-up.
  const [open, setOpen] = useState(false)
  if (position !== 'above' || !reading) {
    return null
  }
  return (
    <>
      <Pressable
        ref={keepsFocus}
        accessibilityRole="button"
        accessibilityLabel={reading.accessibilityLabel}
        hitSlop={4}
        onPress={() => {
          if (spanSideStrip) {
            setOpen(true)
          } else {
            sheet.open()
          }
        }}
        style={({ pressed }) => [styles.strip, pressed && composerInputStyles.pressed]}
        testID="composer-usage-strip"
      >
        <Text style={[styles.text, styles.window]} numberOfLines={1}>
          {`${reading.provider} · ${reading.resetsIn}`}
        </Text>
        <ComposerUsageTrack readout={reading.readout} color={reading.color} />
        <Text style={styles.text} numberOfLines={1}>
          {reading.percentLabel}
        </Text>
      </Pressable>
      {spanSideStrip ? (
        <ComposerUsageSheet
          visible={open}
          onClose={() => setOpen(false)}
          usage={reading.usage}
          snapshot={reading.snapshot}
          spanSideStrip={spanSideStrip}
        />
      ) : (
        sheet.inlineSheet
      )}
    </>
  )
}

const LABEL_GAP = spacing.xs

function composerUsageMeterWidth(barLineWidth: number, percentWidth: number): number {
  return Math.max(barLineWidth, percentWidth)
}

/** What fits in `room`; everything shows until it is measured. */
function composerUsageMeterFit(
  room: number | null,
  resetWidth: number | null,
  compactWidth: number | null,
  percentWidth: number | null
): { meter: boolean; label: 'full' | 'compact' | null } {
  if (room === null || resetWidth === null || compactWidth === null || percentWidth === null) {
    return { meter: true, label: 'full' }
  }
  const needs = (labelWidth: number): number =>
    composerUsageMeterWidth(labelWidth + LABEL_GAP + TRACK_MIN_WIDTH, percentWidth)
  return {
    meter: room >= composerUsageMeterWidth(TRACK_MIN_WIDTH, percentWidth),
    label: room >= needs(resetWidth) ? 'full' : room >= needs(compactWidth) ? 'compact' : null
  }
}

const stylesSheet = themedStyleSheet((colors) => ({
  // Basis is the meter's width, not 0, so the model pill gives way first and the meter keeps its labels.
  slot: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    alignItems: 'center',
    minWidth: 0
  },
  // Cancels one row gap, so an empty spacer squeezed to nothing hands the model pill all its room.
  emptySlot: {
    marginLeft: -spacing.sm
  },
  meter: {
    justifyContent: 'center',
    gap: 2,
    minHeight: 28,
    maxWidth: '100%',
    borderRadius: radii.pill
  },
  percent: {
    textAlign: 'center'
  },
  barLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: LABEL_GAP
  },
  // Inset like the message text below it, so the two share a left edge.
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 20,
    paddingHorizontal: MESSAGE_PADDING_HORIZONTAL,
    marginBottom: spacing.xs,
    borderRadius: radii.pill
  },
  // Zero-height and clipped, but wide, so a two-word label measures on one line without showing.
  measure: {
    position: 'absolute',
    width: 1000,
    height: 0,
    overflow: 'hidden',
    flexDirection: 'row'
  },
  text: {
    fontSize: typography.captionSize,
    lineHeight: 13,
    color: colors.textSecondary,
    flexShrink: 0,
    fontVariant: ['tabular-nums']
  },
  window: {
    color: colors.textMuted
  },
  track: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: TRACK_MIN_WIDTH,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.translucentFill,
    overflow: 'hidden'
  },
  fill: {
    height: '100%',
    borderRadius: radii.pill
  }
}))
