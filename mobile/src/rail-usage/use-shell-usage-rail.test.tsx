import { useState } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { expect, it, vi } from 'vitest'
import { makeTestBotItem } from '../../../src/shared/bots/items/bot-item.test-fixture'
import { SideRail, SideRailProvider } from '../layout/side-rail'
import type { BridgeSideStripFree } from '../mobile-web-shell/bridge/page-geometry/bridge-side-strip-cover'
import { useFocusedUsageRail, useShellUsageRail } from './use-shell-usage-rail'
import { TabletUsageRail, useTabletUsageRail } from './TabletUsageRail'

const { rail } = vi.hoisted(() => {
  const rail: { keyboard: number; onKeyboardChange: ((height: number) => void) | null } = {
    keyboard: 0,
    onKeyboardChange: null
  }
  return { rail }
})
vi.mock('../theme/use-mobile-color-scheme', () => ({ useMobileColors: () => ({}) }))
vi.mock('../theme/themed-styles', () => ({
  themedStyleSheet: () => ({}),
  useThemedStyles: () => ({})
}))
vi.mock('react-native', () => ({
  ScrollView: 'ScrollView',
  View: 'View',
  StyleSheet: { create: (styles: unknown) => styles },
  useWindowDimensions: () => ({ width: 466, height: 680 })
}))
vi.mock('../components/nav-bar/NavBarButton', () => ({
  NavBarButtonGroup: ({ children }: React.PropsWithChildren) => children,
  RailCapsule: 'RailCapsule'
}))
vi.mock('../platform/keyboard/keyboard-persisting-taps', () => ({
  useKeyboardPersistingTaps: () => undefined
}))
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 84, bottom: 0 })
}))
vi.mock('../platform/keyboard/keyboard-occlusion', () => ({
  currentSoftKeyboardHeight: () => rail.keyboard,
  subscribeSoftKeyboard: (onChange: (height: number) => void) => {
    rail.onKeyboardChange = onChange
    return () => {
      rail.onKeyboardChange = null
    }
  }
}))
vi.mock('../layout/reserved-regions', () => ({
  useReservedRegions: () => ({
    occlusions: [{ x: 382, y: 0, width: 84, height: 150 }],
    hasFoldDivision: false
  })
}))
vi.mock('expo-router', () => ({ useFocusEffect: () => {} }))
vi.mock('../transport/connection/host-client-hooks', () => ({
  useHostClient: () => ({ client: null })
}))
vi.mock('../composer-usage/accounts-snapshot-store', () => ({ useAccountsSnapshot: () => null }))
vi.mock('../composer-usage/use-reset-countdown-now', () => ({ useResetCountdownNow: () => 0 }))
vi.mock('../composer-usage/ComposerUsageSheet', () => ({ ComposerUsageSheet: () => null }))
vi.mock('../components/bottom-drawer/bottom-drawer-modal-host', () => ({
  BottomDrawerModalHost: ({ children }: React.PropsWithChildren) => children
}))
vi.mock('../components/list/MobileEdgeFade', () => ({ MobileEdgeFade: () => null }))
vi.mock('./RailUsageRing', () => ({
  RailUsageRing: () => <span data-testid="rail-usage-ring" />
}))
vi.mock('./rail-usage-model', () => ({
  listRailUsage: () => [{ provider: 'codex', windows: [] }],
  railRingCenter: () => 42
}))
vi.mock('./use-host-rail-bots', () => ({
  useHostRailBotsSource: (hostId: string | null) => hostId && { needsYou: 1 }
}))
vi.mock('./RailItemsButton', () => ({
  RailItemsButton: ({ onPress }: { onPress: () => void }) => (
    <button onClick={onPress}>Items</button>
  )
}))

const item = makeTestBotItem(211, {
  status: 'needs_you',
  version: 7,
  question: {
    eventId: 'e6',
    text: 'Can you sign in to the test account?',
    gist: 'Test account sign-in',
    decisions: [{ question: 'Can you sign in to the test account?', replies: [] }]
  }
})

vi.mock('./RailBotItemsSheet', () => ({
  RailBotItemsSheet: function Sheet({ visible, bots }: { visible: boolean; bots: unknown }) {
    const [detail, setDetail] = useState(false)
    if (!visible || !bots) {
      return null
    }
    return detail ? (
      <input aria-label={item.question?.text} autoFocus />
    ) : (
      <button onClick={() => setDetail(true)}>{item.number}</button>
    )
  }
}))

function Screen({ room }: { room: BridgeSideStripFree | null }) {
  useShellUsageRail('host', room)
  return null
}

function view(room: BridgeSideStripFree | null) {
  return (
    <SideRailProvider>
      <Screen room={room} />
    </SideRailProvider>
  )
}

it('keeps the open item when its free-text keyboard covers the chat rail', () => {
  let tree!: ReactTestRenderer
  act(() => {
    tree = create(view({ top: 200, bottom: 340 }))
  })
  act(() => tree.root.findByType('button').props.onClick())
  act(() => tree.root.findAllByType('button')[1]!.props.onClick())
  act(() => {
    rail.keyboard = 440
    rail.onKeyboardChange?.(rail.keyboard)
  })
  expect(tree.root.findAllByType('button')).toHaveLength(0)
  expect(tree.root.findByType('input').props['aria-label']).toBe(
    'Can you sign in to the test account?'
  )
  act(() => tree.update(view(null)))
  expect(tree.root.findByType('input').props['aria-label']).toBe(
    'Can you sign in to the test account?'
  )
  act(() => tree.unmount())
})

it('does not clobber upstream Home tabs on the side rail when Home usage rail is hidden', () => {
  rail.keyboard = 0
  function HomeWithTabsAndHiddenUsage() {
    useFocusedUsageRail(null, null)
    return (
      <SideRail slot="tabs">
        <button>HomeTabs</button>
      </SideRail>
    )
  }

  let tree!: ReactTestRenderer
  act(() => {
    tree = create(
      <SideRailProvider>
        <HomeWithTabsAndHiddenUsage />
      </SideRailProvider>
    )
  })
  const buttons = tree.root.findAllByType('button')
  expect(buttons).toHaveLength(1)
  expect(buttons[0]!.props.children).toBe('HomeTabs')
  act(() => tree.unmount())
})

it('does not render quota usage rings on the Duo side rail while keeping the Items button intact', () => {
  rail.keyboard = 0
  let tree!: ReactTestRenderer
  act(() => {
    tree = create(view({ top: 200, bottom: 340 }))
  })
  expect(tree.root.findAllByProps({ 'data-testid': 'rail-usage-ring' })).toHaveLength(0)
  expect(tree.root.findAllByProps({ testID: 'rail-usage-stack' })).toHaveLength(0)
  expect(tree.root.findAllByType('button').map((node) => node.props.children)).toEqual(['Items'])
  act(() => tree.unmount())
})

it('keeps the tablet/compact usage side rail disabled and forwards layout callbacks', () => {
  const onShellLayout = vi.fn()
  let capturedState: ReturnType<typeof useTabletUsageRail> | null = null
  function TabletProbe() {
    const state = useTabletUsageRail('host', onShellLayout, true)
    capturedState = state
    return <TabletUsageRail rail={state} />
  }
  let tree!: ReactTestRenderer
  act(() => {
    tree = create(<TabletProbe />)
  })
  expect(tree.toJSON()).toBeNull()
  expect(capturedState).not.toBeNull()
  expect(capturedState!.width).toBe(0)
  expect(capturedState!.floatingToggle).toBe(false)
  expect(capturedState!.pageStyle).toBeNull()
  const fakeEvent = { nativeEvent: { layout: { x: 0, y: 12, width: 800, height: 600 } } } as never
  capturedState!.onPageLayout(fakeEvent)
  expect(onShellLayout).toHaveBeenCalledWith(fakeEvent)
  act(() => tree.unmount())
})
