import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { Slot, usePathname } from 'expo-router'
import { SafeAreaFrameContext, SafeAreaInsetsContext } from 'react-native-safe-area-context'
import { ZERO_SAFE_AREA_INSETS } from '../src/mobile-web-shell/bridge/page-geometry/bridge-safe-area-insets'
import { useHomePanes } from '../src/layout/use-home-panes.web'
import { SideRailProvider } from '../src/layout/side-rail'
import { SideSafeArea } from '../src/layout/side-safe-area'
import { isAppPagePathname } from '../src/mobile-web-shell/page-storage/page-storage-keys'
import { SessionListLongPressProvider } from '../src/navigation/session-list-long-press'
import { usePageBridgeClient } from '../src/transport/connection/client-context.web'
import { themedStyleSheet, useThemedStyles } from '../src/theme/themed-styles'
import { isOverlayPageRoute } from '../src/new-workspace/overlay-page-route'
import { usePageGeometry } from '../src/layout/reserved-regions.web'
import { useDuoRailFreeBand } from '../src/session/duo-rail-free-band'

// The session lays its chat across the Duo's status column itself; every other page stays clear of it.
const SESSION_ROUTE = /^\/h\/[^/]+\/session\//

// Provide shell insets below ExpoRoot (WebView CSS env insets are zero); pad only sides to avoid DefaultNavigator’s duplicate all-edge SafeAreaView.
export default function PageRootLayout() {
  return (
    <SessionListLongPressProvider>
      <PageRootLayoutContent />
    </SessionListLongPressProvider>
  )
}

function PageRootLayoutContent() {
  const styles = useThemedStyles(stylesSheet)
  const client = usePageBridgeClient()
  const insets = useSyncExternalStore(
    client.onSafeAreaInsetsUpdate,
    () => client.getShellSession()?.safeAreaInsets ?? ZERO_SAFE_AREA_INSETS
  )
  const { width, height } = useWindowDimensions()
  const pathname = usePathname()
  const homePanes = useHomePanes()
  const transparent = isOverlayPageRoute(pathname)
  const { sideRail } = usePageGeometry()
  const releaseSide =
    sideRail && SESSION_ROUTE.test(pathname)
      ? insets.right >= insets.left
        ? 'right'
        : 'left'
      : null
  // The shell draws usage rings on the strip unless the page is laid across it, or in the span it leaves empty.
  const covered = releaseSide !== null
  const band = useDuoRailFreeBand()
  const free = covered ? band : null
  useEffect(() => {
    client.notifySideStripCover(covered, free)
  }, [client, covered, free])
  const frame = useMemo(() => ({ x: 0, y: 0, width, height }), [width, height])
  return (
    <SafeAreaFrameContext.Provider value={frame}>
      <SafeAreaInsetsContext.Provider value={insets}>
        <View
          style={[
            styles.root,
            isAppPagePathname(pathname) && styles.appPage,
            transparent && styles.transparent
          ]}
        >
          <SideRailProvider>
            <SideSafeArea releaseSide={releaseSide}>
              {homePanes ? homePanes(<Slot />) : <Slot />}
            </SideSafeArea>
          </SideRailProvider>
        </View>
      </SafeAreaInsetsContext.Provider>
    </SafeAreaFrameContext.Provider>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  root: {
    flex: 1,
    backgroundColor: colors.bgBase
  },
  // Shows in the side strips, which the app's own screens leave to it.
  appPage: { backgroundColor: colors.groupedPage },
  transparent: {
    backgroundColor: 'transparent'
  }
}))
