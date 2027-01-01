import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Easing, Platform, Pressable, View, StyleSheet } from 'react-native'
import { ArrowDown, ArrowUp } from 'lucide-react-native'
import { SHEET_CURVE } from '../../../components/motion/sheet-motion-values'
import { useReduceMotion } from '../../../platform/accessibility/use-reduced-motion'
import { feedback, radii } from '../../../theme/mobile-theme'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import {
  NATIVE_CHAT_FAB_GAP,
  NATIVE_CHAT_FAB_SIZE,
  stylesSheet
} from '../mobile-native-chat-view-styles'
import { GLASS_ON } from '../../../components/glass/glass-surface'
import { NavBarButton } from '../../../components/nav-bar/NavBarButton'
import { NavRailButton } from '../../../components/nav-bar/NavRailButton'
import { useNavRail, useNavRailRoomOverKeyboard } from '../../../layout/nav-rail'
import { useIsStepping } from '../../../navigation/open-beside'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { MobileEdgeFade } from '../../../components/list/MobileEdgeFade'
import { useThemedStyles } from '../../../theme/themed-styles'
import type { DuoRailControlFrame, DuoRailJumpFrames } from '../../../layout/duo-status-row'

const FAB_LIFT = NATIVE_CHAT_FAB_SIZE + NATIVE_CHAT_FAB_GAP
const RAIL_ICON_STROKE = 2.1

function jumpEasing() {
  return Easing.bezier(...SHEET_CURVE)
}

const railButton = {
  borderRadius: radii.pill,
  alignItems: 'center' as const,
  justifyContent: 'center' as const
}

function useShown(shown: boolean): Animated.Value {
  const value = useRef(new Animated.Value(shown ? 1 : 0)).current
  const reducedMotion = useReduceMotion()
  useEffect(() => {
    if (reducedMotion) {
      value.setValue(shown ? 1 : 0)
      return
    }
    const animation = Animated.timing(value, {
      toValue: shown ? 1 : 0,
      duration: shown ? 160 : 120,
      easing: jumpEasing(),
      useNativeDriver: Platform.OS !== 'web'
    })
    animation.start()
    return () => animation.stop()
  }, [reducedMotion, shown, value])
  return value
}

function ChatJumpButton({
  shown,
  shownValue,
  bottom,
  frame,
  label,
  onPress,
  icon
}: {
  shown: boolean
  shownValue: Animated.Value
  bottom?: number | Animated.AnimatedInterpolation<number>
  frame?: {
    top: number | Animated.AnimatedInterpolation<number>
    left: number
    size: number
  }
  label: string
  onPress: () => void
  icon: ReactNode
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const reducedMotion = useReduceMotion()
  const scale = reducedMotion
    ? 1
    : shownValue.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] })
  return (
    <Animated.View
      pointerEvents={shown ? 'box-none' : 'none'}
      aria-hidden={!shown}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={
        frame
          ? {
              position: 'absolute',
              top: frame.top,
              left: frame.left,
              width: frame.size,
              height: frame.size
            }
          : { position: 'absolute', right: 0, bottom }
      }
    >
      <Animated.View style={{ opacity: shownValue, transform: [{ scale }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? label : undefined}
          disabled={!shown}
          focusable={shown}
          style={({ pressed }) => [
            frame ? [railButton, { backgroundColor: colors.bgRaised }] : styles.fab,
            frame ? { width: frame.size, height: frame.size } : null,
            pressed && { opacity: feedback.pressedOpacity }
          ]}
          // A 44 pt target around the 38 pt button.
          hitSlop={frame ? undefined : 3}
          onPress={onPress}
        >
          {/* The glyph is not the control. A page click on the path never reaches onPress. */}
          <View collapsable={false} pointerEvents="none">
            {icon}
          </View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  )
}

function railFrame(
  top: number | Animated.AnimatedInterpolation<number>,
  slot: DuoRailControlFrame
) {
  return { top, left: slot.left, size: slot.size }
}

/** What floats over the transcript: its edge fades and the jump to the latest message. */
export function MobileNativeChatFloatingControls({
  showJumpToTail,
  onJumpToTail,
  showPreviousMessage = false,
  onJumpToPrevious,
  canvasFades = false,
  staysOver = false,
  rail
}: {
  showJumpToTail: boolean
  onJumpToTail: () => void
  showPreviousMessage?: boolean
  onJumpToPrevious?: (animated: boolean) => void
  /** A chat on the chat canvas; bot screens on other grounds draw none. */
  canvasFades?: boolean
  /** Keeps the jump here where a side strip would take it: a terminal's keys fill that. */
  staysOver?: boolean
  rail?: DuoRailJumpFrames | null
}): React.JSX.Element {
  const overKeyboard = useNavRailRoomOverKeyboard() !== null
  // Feed's steps need its place in the strip, so it floats over the chat.
  const stepping = useIsStepping()
  const navRail = useNavRail()
  const inRail = !rail && navRail && !staysOver && !overKeyboard && !stepping
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const reducedMotion = useReduceMotion()
  // Stays mounted so a scroll that flips it mid-fade turns the fade around instead of popping.
  const tailShown = useShown(showJumpToTail)
  const previousShown = useShown(showPreviousMessage)
  // Separate from the native-driver fade: `bottom` cannot run on the native driver.
  const tailLift = useRef(new Animated.Value(showJumpToTail ? 1 : 0)).current
  useEffect(() => {
    if (reducedMotion) {
      tailLift.setValue(showJumpToTail ? 1 : 0)
      return
    }
    const animation = Animated.timing(tailLift, {
      toValue: showJumpToTail ? 1 : 0,
      duration: showJumpToTail ? 160 : 120,
      easing: jumpEasing(),
      useNativeDriver: false
    })
    animation.start()
    return () => animation.stop()
  }, [reducedMotion, showJumpToTail, tailLift])
  const iconSize = rail ? rail.latest.size / 2 : 18
  const iconStroke = rail ? RAIL_ICON_STROKE : 2.2
  // Sit on the latest button while it is visible, then drop into its place when it hides.
  const previousBottom = tailLift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, FAB_LIFT]
  })
  const previousTop =
    rail === undefined || rail === null
      ? null
      : tailLift.interpolate({
          inputRange: [0, 1],
          outputRange: [rail.latest.top, rail.previous.top]
        })
  const jumpLabel = t('session.nativeChatFloatingControls.scrollToLatest', 'Scroll to latest')
  return (
    <>
      {/* Rows fade into the canvas under the tabs and above the composer, not at a hard edge; glass lets them run on under both. */}
      {canvasFades && !rail && !GLASS_ON ? <MobileNativeChatCanvasFades /> : null}
      {inRail && showJumpToTail ? (
        <NavRailButton slot="latest">
          <NavBarButton icon={ArrowDown} accessibilityLabel={jumpLabel} onPress={onJumpToTail} />
        </NavRailButton>
      ) : null}
      <View
        pointerEvents="box-none"
        style={
          rail
            ? StyleSheet.absoluteFill
            : [styles.floatingControls, inRail && styles.floatingControlsInRail]
        }
      >
        <ChatJumpButton
          shown={showPreviousMessage}
          shownValue={previousShown}
          bottom={previousTop === null ? previousBottom : undefined}
          frame={
            previousTop === null || rail == null ? undefined : railFrame(previousTop, rail.previous)
          }
          label={t('session.nativeChatFloatingControls.previousMessage', 'Previous message')}
          onPress={() => onJumpToPrevious?.(!reducedMotion)}
          icon={<ArrowUp size={iconSize} color={colors.textPrimary} strokeWidth={iconStroke} />}
        />
        <ChatJumpButton
          shown={showJumpToTail}
          shownValue={tailShown}
          bottom={rail ? undefined : 0}
          frame={rail ? railFrame(rail.latest.top, rail.latest) : undefined}
          label={jumpLabel}
          onPress={onJumpToTail}
          icon={<ArrowDown size={iconSize} color={colors.textPrimary} strokeWidth={iconStroke} />}
        />
      </View>
    </>
  )
}

export function MobileNativeChatCanvasFades() {
  const colors = useMobileColors()
  return (
    <>
      <MobileEdgeFade edge="top" color={colors.chatCanvas} />
      <MobileEdgeFade edge="bottom" color={colors.chatCanvas} />
    </>
  )
}
