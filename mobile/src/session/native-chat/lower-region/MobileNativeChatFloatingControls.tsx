import { useEffect, useRef, type ReactNode } from 'react'
import { Animated, Easing, Platform, Pressable, View } from 'react-native'
import { ArrowDown, ArrowUp } from 'lucide-react-native'
import { SHEET_CURVE } from '../../../components/motion/sheet-motion-values'
import { useReduceMotion } from '../../../platform/accessibility/use-reduced-motion'
import { feedback } from '../../../theme/mobile-theme'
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
import { MobileEdgeFade } from '../../../components/list/MobileEdgeFade'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { useThemedStyles } from '../../../theme/themed-styles'

const JUMP_EASING = Easing.bezier(...SHEET_CURVE)
const FAB_LIFT = NATIVE_CHAT_FAB_SIZE + NATIVE_CHAT_FAB_GAP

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
      easing: JUMP_EASING,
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
  label,
  onPress,
  icon
}: {
  shown: boolean
  shownValue: Animated.Value
  bottom: number | Animated.AnimatedInterpolation<number>
  label: string
  onPress: () => void
  icon: ReactNode
}): React.JSX.Element {
  const styles = useThemedStyles(stylesSheet)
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
      style={{ position: 'absolute', right: 0, bottom }}
    >
      <Animated.View style={{ opacity: shownValue, transform: [{ scale }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? label : undefined}
          disabled={!shown}
          focusable={shown}
          style={({ pressed }) => [styles.fab, pressed && { opacity: feedback.pressedOpacity }]}
          // A 44 pt target around the 38 pt button.
          hitSlop={3}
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

/** What floats over the transcript: its edge fades and the jump to the latest message. */
export function MobileNativeChatFloatingControls({
  showJumpToTail,
  onJumpToTail,
  showPreviousMessage = false,
  onJumpToPrevious,
  canvasFades = false,
  staysOver = false
}: {
  showJumpToTail: boolean
  onJumpToTail: () => void
  showPreviousMessage?: boolean
  onJumpToPrevious?: (animated: boolean) => void
  /** A chat on the chat canvas; bot screens on other grounds draw none. */
  canvasFades?: boolean
  /** Keeps the jump here where a side strip would take it: a terminal's keys fill that. */
  staysOver?: boolean
}): React.JSX.Element {
  const overKeyboard = useNavRailRoomOverKeyboard() !== null
  // Feed's steps need its place in the strip, so it floats over the chat.
  const stepping = useIsStepping()
  const inRail = useNavRail() && !staysOver && !overKeyboard && !stepping
  const styles = useThemedStyles(stylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const reducedMotion = useReduceMotion()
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
      easing: JUMP_EASING,
      useNativeDriver: false
    })
    animation.start()
    return () => animation.stop()
  }, [reducedMotion, showJumpToTail, tailLift])
  // Sit on the latest button while it is visible, then drop into its place when it hides.
  const previousBottom = tailLift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, FAB_LIFT]
  })
  const jumpLabel = t('session.nativeChatFloatingControls.scrollToLatest', 'Scroll to latest')
  return (
    <>
      {/* Rows fade into the canvas under the tabs and above the composer, not at a hard edge; glass lets them run on under both. */}
      {canvasFades && !GLASS_ON ? (
        <>
          <MobileEdgeFade edge="top" color={colors.chatCanvas} />
          <MobileEdgeFade edge="bottom" color={colors.chatCanvas} />
        </>
      ) : null}
      {inRail && showJumpToTail ? (
        <NavRailButton slot="latest">
          <NavBarButton icon={ArrowDown} accessibilityLabel={jumpLabel} onPress={onJumpToTail} />
        </NavRailButton>
      ) : null}
      <View
        pointerEvents="box-none"
        style={[styles.floatingControls, inRail && styles.floatingControlsInRail]}
      >
        <ChatJumpButton
          shown={showPreviousMessage}
          shownValue={previousShown}
          bottom={previousBottom}
          label={t('session.nativeChatFloatingControls.previousMessage', 'Previous message')}
          onPress={() => onJumpToPrevious?.(!reducedMotion)}
          icon={<ArrowUp size={18} color={colors.textPrimary} strokeWidth={2.2} />}
        />
        <ChatJumpButton
          shown={showJumpToTail}
          shownValue={tailShown}
          bottom={0}
          label={jumpLabel}
          onPress={onJumpToTail}
          icon={<ArrowDown size={18} color={colors.textPrimary} strokeWidth={2.2} />}
        />
      </View>
    </>
  )
}
