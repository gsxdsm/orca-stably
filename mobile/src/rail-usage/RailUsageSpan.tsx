import { createContext, useMemo, type ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { useSideRailStrip } from '../layout/side-rail'
import type { BridgeSideStripFree } from '../mobile-web-shell/bridge/page-geometry/bridge-side-strip-cover'

export const RailUsageBandContext = createContext<{
  height: number
  atStripTop: boolean
  hasJumpButtons: boolean
} | null>(null)

/** Confines rail content to one span of the strip, in window points, while a chat uses the rest. */
export function RailUsageSpan({
  span,
  children
}: {
  span: BridgeSideStripFree
  children: ReactNode
}): React.JSX.Element | null {
  const strip = useSideRailStrip()
  const windowHeight = useWindowDimensions().height
  const stripTop = strip?.top ?? 0
  const top = Math.max(span.top, stripTop)
  const bottom = Math.min(span.bottom, windowHeight - (strip?.bottom ?? 0))
  const atStripTop = top === stripTop
  const height = bottom - top
  const hasJumpButtons = span.hasJumpButtons === true
  const band = useMemo(
    () => ({ height, atStripTop, hasJumpButtons }),
    [height, atStripTop, hasJumpButtons]
  )
  if (strip === null || height <= 0) {
    return null
  }
  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: top - strip.top,
        height
      }}
    >
      <RailUsageBandContext.Provider value={band}>{children}</RailUsageBandContext.Provider>
    </View>
  )
}
