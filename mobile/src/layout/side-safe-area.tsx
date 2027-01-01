import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  ReleasedSideInsetContext,
  SideReleaseClaimContext,
  resolveReleasedSideInset,
  type ReleasedSideInset
} from './released-side-inset'
import { Platform, StyleSheet, View } from 'react-native'
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaFrame,
  useSafeAreaInsets,
  type EdgeInsets
} from 'react-native-safe-area-context'

const WindowSafeAreaInsetsContext = createContext<EdgeInsets | null>(null)

// Inset side cutouts/navigation bars once, then expose the inset frame and insets so descendants neither inset twice nor size past it.
// `inset` false leaves both to whoever is inside, in the same tree, so changing it never remounts them.
// A claiming screen takes the wider side, which is the status column's, and pads that side itself.
export function SideSafeArea({
  children,
  inset = true,
  releaseSide = null
}: {
  children: ReactNode
  inset?: boolean
  releaseSide?: 'left' | 'right' | null
}) {
  const insets = useSafeAreaInsets()
  const frame = useSafeAreaFrame()
  const windowInsets = useContext(WindowSafeAreaInsetsContext)
  const parentReleased = useContext(ReleasedSideInsetContext)
  const [claims, setClaims] = useState(0)
  const claim = useCallback((claimed: boolean) => {
    if (!claimed) {
      return () => undefined
    }
    setClaims((count) => count + 1)
    return () => setClaims((count) => count - 1)
  }, [])
  // Release only while this level is the one insetting; otherwise the insets pass through.
  const side = inset
    ? (releaseSide ?? (claims > 0 ? (insets.right >= insets.left ? 'right' : 'left') : null))
    : null
  const released = useMemo<ReleasedSideInset | null>(
    () => resolveReleasedSideInset({ inset, side, insets, parentReleased }),
    [inset, side, insets, parentReleased]
  )
  const padLeft = inset ? (released?.side === 'left' ? 0 : insets.left) : 0
  const padRight = inset ? (released?.side === 'right' ? 0 : insets.right) : 0
  const areaInsets = useMemo(
    () => (inset ? { ...insets, left: 0, right: 0 } : insets),
    [inset, insets]
  )
  const areaFrame = useMemo(
    () => ({
      ...frame,
      x: frame.x + padLeft,
      width: Math.max(0, frame.width - padLeft - padRight)
    }),
    [frame, padLeft, padRight]
  )
  const area = (
    <WindowSafeAreaInsetsContext.Provider value={windowInsets ?? insets}>
      <SideReleaseClaimContext.Provider value={claim}>
        <ReleasedSideInsetContext.Provider value={released}>
          <SafeAreaFrameContext.Provider value={areaFrame}>
            <SafeAreaInsetsContext.Provider value={areaInsets}>
              {children}
            </SafeAreaInsetsContext.Provider>
          </SafeAreaFrameContext.Provider>
        </ReleasedSideInsetContext.Provider>
      </SideReleaseClaimContext.Provider>
    </WindowSafeAreaInsetsContext.Provider>
  )
  // Margins, not padding: overflow clips to the padding box, and the clip keeps sliding screens out of the inset strips.
  // Native SafeAreaView measures its nearest native provider, so nest one inside this View; web reads the adjusted context.
  return (
    <View style={[styles.area, { marginLeft: padLeft, marginRight: padRight }]}>
      {Platform.OS === 'web' ? area : <SafeAreaProvider>{area}</SafeAreaProvider>}
    </View>
  )
}

// Modals own a separate window outside SideSafeArea and need the original window insets.
export function useWindowSafeAreaInsets(): EdgeInsets {
  const insets = useSafeAreaInsets()
  return useContext(WindowSafeAreaInsetsContext) ?? insets
}

const styles = StyleSheet.create({
  area: { flex: 1, overflow: 'hidden' }
})
