import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { useContext, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { composerInputStylesSheet } from '../components/composer-input/composer-input-styles'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useKeyboardPersistingTaps } from '../platform/keyboard/keyboard-persisting-taps'
import { useThemedStyles } from '../theme/themed-styles'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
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
  ComposerUsagePaneWidthContext,
  ComposerUsageTabAgentContext
} from './composer-usage-client-context'
import { useComposerUsageDisplay } from './composer-usage-display-preference'
import {
  composerUsageMeterReadout,
  type ComposerUsageMeterReadout
} from './composer-usage-meter-readout'
import { COMPOSER_USAGE_LABEL_GAP, composerUsageMeterStyles } from './composer-usage-meter-styles'
import { useComposerUsagePosition } from './composer-usage-position-preference'
import { useComposerUsageWindow } from './composer-usage-window-preference'
import { useComposerUsageSheetOpener } from './ComposerUsageSheetHost'
import {
  composerUsagePaneAllowsWideMeter,
  composerUsageWideMeterLayout
} from './composer-usage-wide-meter'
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
  spanSideStrip?: boolean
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
    color: usageWindowPaceColor(entry.window, now, colors, thresholds),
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

/** The composer action row's usage meter: hugs its compact width on narrow panes and centers wide bars on full-width panes. */
export function ComposerUsageSlot({
  agent,
  spanSideStrip = false
}: Props): React.JSX.Element | null {
  const styles = useThemedStyles(composerUsageMeterStyles)
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  const position = useComposerUsagePosition()
  const paneWidth = useContext(ComposerUsagePaneWidthContext)
  const reading = useComposerUsageReading(agent)
  const [room, setRoom] = useState<number | null>(null)
  // The full meter's width, whatever part of it shows, so the row never re-splits as parts drop.
  const [basis, setBasis] = useState<number | null>(null)
  if (position === 'above') {
    return <View style={[inputStyles.actionSpacer, slotStyles.emptySlot]} />
  }
  if (!reading) {
    return null
  }
  const canUseWide = composerUsagePaneAllowsWideMeter(paneWidth)
  return (
    <View
      style={
        canUseWide
          ? [inputStyles.actionSpacer, styles.wideSlot, basis !== null && { flexBasis: basis }]
          : styles.compactSlot
      }
      onLayout={(event) => {
        const width = event.nativeEvent.layout.width
        setRoom((current) => (current === width ? current : width))
      }}
    >
      <ComposerUsageMeterBody
        reading={reading}
        spanSideStrip={spanSideStrip}
        room={canUseWide ? room : null}
        paneWidth={paneWidth}
        compactOnly={!canUseWide}
        onFullWidth={setBasis}
      />
    </View>
  )
}

const slotStyles = StyleSheet.create({
  // Holds the row's middle when the meter sits above the text, so trailing controls stay right.
  emptySlot: {
    minWidth: 0
  }
})

/** Time-to-reset label and percent over a full-width bar: narrow enough to leave the model pill its name. */
export function ComposerUsageMeter({
  agent,
  spanSideStrip = false,
  room = null,
  paneWidth,
  onFullWidth
}: Props & {
  /** The slot's width: short of the full meter, the reset label shortens, then it and the meter drop. */
  room?: number | null
  paneWidth?: number | null
  onFullWidth?: (width: number | null) => void
}): React.JSX.Element | null {
  const contextPaneWidth = useContext(ComposerUsagePaneWidthContext)
  const reading = useComposerUsageReading(agent)
  const resolvedPaneWidth = paneWidth === undefined ? contextPaneWidth : paneWidth
  if (!reading) {
    return null
  }
  return (
    <ComposerUsageMeterBody
      reading={reading}
      spanSideStrip={spanSideStrip}
      room={room}
      paneWidth={resolvedPaneWidth}
      compactOnly={false}
      onFullWidth={onFullWidth}
    />
  )
}

function ComposerUsageMeterBody({
  reading,
  spanSideStrip,
  room,
  paneWidth,
  compactOnly,
  onFullWidth
}: {
  reading: Reading
  spanSideStrip: boolean
  room: number | null
  paneWidth: number | null
  compactOnly: boolean
  onFullWidth?: (width: number | null) => void
}): React.JSX.Element {
  const styles = useThemedStyles(composerUsageMeterStyles)
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  // Keep focus in the composer field so the idle-collapsible pill does not unmount the bar mid-tap.
  const keepsFocus = useKeyboardPersistingTaps('always')
  const sheet = useComposerUsageSheetOpener(reading.usage, reading.snapshot, spanSideStrip)
  // The labels' own widths, measured off the row, so a dropped label still reports its need.
  const [resetWidth, setResetWidth] = useState<number | null>(null)
  const [compactWidth, setCompactWidth] = useState<number | null>(null)
  const [percentWidth, setPercentWidth] = useState<number | null>(null)
  // The same two at the wide meter's size, so it keeps the full reset label and shortens the bar.
  const [wideResetWidth, setWideResetWidth] = useState<number | null>(null)
  const [widePercentWidth, setWidePercentWidth] = useState<number | null>(null)
  const fullWidth =
    resetWidth !== null && percentWidth !== null
      ? composerUsageMeterWidth(
          resetWidth + COMPOSER_USAGE_LABEL_GAP + TRACK_MIN_WIDTH,
          percentWidth
        )
      : null
  useEffect(() => onFullWidth?.(fullWidth), [fullWidth, onFullWidth])
  const wide = compactOnly
    ? null
    : composerUsageWideMeterLayout({
        room,
        paneWidth,
        fullLabelWidth: wideResetWidth,
        percentWidth: widePercentWidth,
        gap: COMPOSER_USAGE_WIDE_GAP
      })
  const fit = compactOnly
    ? ({ meter: true, resetLabelSize: 'compact' } as const)
    : composerUsageMeterFit(room, resetWidth, compactWidth, percentWidth)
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
          style={({ pressed }) => [styles.meter, pressed && inputStyles.pressed]}
          testID="composer-usage-meter"
        >
          <Text style={[styles.text, styles.percent]} numberOfLines={1}>
            {reading.percentLabel}
          </Text>
          <View style={[styles.barLine, compactOnly && styles.compactBarLine]}>
            {fit.resetLabelSize ? (
              <Text style={[styles.text, styles.window]} numberOfLines={1}>
                {fit.resetLabelSize === 'full' ? reading.resetsIn : reading.resetsInCompact}
              </Text>
            ) : null}
            <ComposerUsageTrack readout={reading.readout} color={reading.color} />
          </View>
        </Pressable>
      ) : null}
      {compactOnly ? null : (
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
      )}
      {sheet.inlineSheet}
    </>
  )
}

/** The meter as one full-width line over the composer text, when the owner moves it out of the controls row. */
export function ComposerUsageStrip({
  agent,
  spanSideStrip = false
}: Props): React.JSX.Element | null {
  const styles = useThemedStyles(composerUsageMeterStyles)
  const inputStyles = useThemedStyles(composerInputStylesSheet)
  const keepsFocus = useKeyboardPersistingTaps('always')
  const position = useComposerUsagePosition()
  const reading = useComposerUsageReading(agent)
  const sheet = useComposerUsageSheetOpener(
    reading?.usage ?? null,
    reading?.snapshot ?? null,
    spanSideStrip
  )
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
        onPress={sheet.open}
        style={({ pressed }) => [styles.strip, pressed && inputStyles.pressed]}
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
      {sheet.inlineSheet}
    </>
  )
}

function composerUsageMeterWidth(barLineWidth: number, percentWidth: number): number {
  return Math.max(barLineWidth, percentWidth)
}

/** What fits in `room`; everything shows until it is measured. */
function composerUsageMeterFit(
  room: number | null,
  resetWidth: number | null,
  compactWidth: number | null,
  percentWidth: number | null
): { meter: boolean; resetLabelSize: 'full' | 'compact' | null } {
  if (room === null || resetWidth === null || compactWidth === null || percentWidth === null) {
    return { meter: true, resetLabelSize: 'full' }
  }
  const needs = (labelWidth: number): number =>
    composerUsageMeterWidth(labelWidth + COMPOSER_USAGE_LABEL_GAP + TRACK_MIN_WIDTH, percentWidth)
  return {
    meter: room >= composerUsageMeterWidth(TRACK_MIN_WIDTH, percentWidth),
    resetLabelSize:
      room >= needs(resetWidth) ? 'full' : room >= needs(compactWidth) ? 'compact' : null
  }
}
