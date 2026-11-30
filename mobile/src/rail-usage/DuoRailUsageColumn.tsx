import { Children, type ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  type SharedValue
} from 'react-native-reanimated'
import { SHEET_CURVE } from '../components/motion/sheet-motion-values'
import { DUO_STATUS_RING_DIAMETER } from '../layout/duo-status-row'
import { useReducedMotionEnabled } from '../platform/accessibility/use-reduced-motion'
import type { RailRingStackFit } from './rail-ring-stack-fit'

export const DUO_RING_LABEL_OVERHANG = 5
export const DUO_ITEMS_VISUAL_SLACK = 3
export const DUO_USAGE_OVERFLOW_HEIGHT = 24
const SIZE = DUO_STATUS_RING_DIAMETER
const RING_PITCH = SIZE + DUO_RING_LABEL_OVERHANG
const ITEMS_PITCH = SIZE + DUO_ITEMS_VISUAL_SLACK
const RESIZE = { duration: 160, easing: Easing.bezier(...SHEET_CURVE) }

type Geometry = { top: number; gap: number; scale: number }

export function DuoRailUsageColumn({
  center,
  room,
  fit,
  items,
  rings,
  overflow
}: {
  center: number
  room: number
  fit: RailRingStackFit
  items: ReactNode
  rings: ReactNode
  overflow: ReactNode
}): React.JSX.Element {
  const { paddingTop, clearGap, diameter, showItems, visibleCount, showOverflow } = fit
  const reduced = useReducedMotionEnabled()
  const reduceMotion =
    reduced === null ? ReduceMotion.System : reduced ? ReduceMotion.Always : ReduceMotion.Never
  const position = useDerivedValue(() => withTiming(paddingTop, { ...RESIZE, reduceMotion }))
  const spacing = useDerivedValue(() => withTiming(clearGap, { ...RESIZE, reduceMotion }))
  const scale = useDerivedValue(() => withTiming(diameter / SIZE, { ...RESIZE, reduceMotion }))
  const geometry = useDerivedValue(() => {
    const fixed = showOverflow ? DUO_USAGE_OVERFLOW_HEIGHT : 0
    const units = visibleCount * RING_PITCH + (showItems ? ITEMS_PITCH : 0)
    const gaps = Math.max(0, visibleCount + Number(showItems) + Number(showOverflow) - 1)
    // Claim the new band immediately. During the tween, tighten spacing before limiting the scale.
    const top = Math.min(position.value, paddingTop, room)
    const available = Math.max(0, room - top - fixed)
    const gap = gaps
      ? Math.min(spacing.value, Math.max(2, (available - units * scale.value) / gaps))
      : 0
    return { top, gap, scale: units ? Math.min(scale.value, (available - gaps * gap) / units) : 1 }
  })

  return (
    <>
      {showItems ? (
        <DuoRailUsageRow center={center} geometry={geometry}>
          {items}
        </DuoRailUsageRow>
      ) : null}
      {Children.map(rings, (ring, index) => (
        <DuoRailUsageRow center={center} geometry={geometry} hasItems={showItems} index={index}>
          {ring}
        </DuoRailUsageRow>
      ))}
      {showOverflow ? (
        <DuoRailUsageRow
          center={center}
          geometry={geometry}
          hasItems={showItems}
          index={visibleCount}
          overflow
        >
          {overflow}
        </DuoRailUsageRow>
      ) : null}
    </>
  )
}

function DuoRailUsageRow({
  center,
  geometry,
  hasItems = false,
  index = 0,
  overflow = false,
  children
}: {
  center: number
  geometry: SharedValue<Geometry>
  hasItems?: boolean
  index?: number
  overflow?: boolean
  children: ReactNode
}): React.JSX.Element {
  const style = useAnimatedStyle(() => {
    const { top, gap, scale } = geometry.value
    const offset = index * (RING_PITCH * scale + gap) + (hasItems ? ITEMS_PITCH * scale + gap : 0)
    return { top: top + offset, transform: [{ scale: overflow ? 1 : scale }] }
  })
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.row, { left: center - SIZE / 2 }, style]}
    >
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { position: 'absolute', width: SIZE, transformOrigin: 'top center' }
})
