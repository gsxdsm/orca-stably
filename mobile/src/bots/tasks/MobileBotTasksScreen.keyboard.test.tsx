import { createElement, type ReactNode } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  isWideLayout: true,
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
  keyboardLift: 0,
  bottomDrawerProps: [] as Record<string, unknown>[]
}))

vi.mock('react-native', () => ({
  BackHandler: { addEventListener: () => ({ remove: () => {} }) },
  Pressable: (props: Record<string, unknown>) => createElement('Pressable', props),
  ScrollView: (props: Record<string, unknown>) => createElement('ScrollView', props),
  StyleSheet: {
    create: <T,>(styles: T): T => styles,
    flatten: (style: unknown) =>
      Array.isArray(style)
        ? Object.assign({}, ...style.filter(Boolean))
        : ((style ?? {}) as Record<string, unknown>),
    hairlineWidth: 1
  },
  Text: (props: Record<string, unknown>) => createElement('Text', props),
  TextInput: (props: Record<string, unknown>) => createElement('TextInput', props),
  View: (props: Record<string, unknown>) => createElement('View', props),
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios },
  useColorScheme: () => 'dark',
  Appearance: { getColorScheme: () => 'dark', addChangeListener: () => ({ remove: () => {} }) }
}))

vi.mock('expo-router', () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn() })
}))

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => state.insets
}))

vi.mock('lucide-react-native', () => {
  const Icon = (props: Record<string, unknown>) => createElement('Icon', props)
  return {
    BarChart3: Icon,
    ChevronDown: Icon,
    ChevronLeft: Icon,
    ChevronRight: Icon,
    Ellipsis: Icon,
    ExternalLink: Icon,
    Inbox: Icon,
    Plus: Icon,
    Search: Icon,
    X: Icon
  }
})

vi.mock('../../layout/responsive-layout', () => ({
  useResponsiveLayout: () => ({ isWideLayout: state.isWideLayout })
}))

vi.mock('../../terminal/session/input-controls/use-mobile-session-keyboard-lift', () => ({
  useMobileSessionKeyboardLift: () => state.keyboardLift
}))

vi.mock('../../hooks/use-now', () => ({
  useNow: () => 1_700_000_000_000
}))

vi.mock('../../i18n/use-mobile-translation', () => ({
  useMobileTranslation: () => (_key: string, fallback: string) => fallback
}))

vi.mock('../../platform/haptics/haptics', () => ({
  triggerError: vi.fn(),
  triggerSuccess: vi.fn()
}))

vi.mock('../../tasks/use-open-mobile-tasks', () => ({
  useOpenMobileTasks: () => vi.fn()
}))

vi.mock('../../host-catalog/selection/use-connected-host-picker', () => ({
  useConnectedHostPicker: () => ({ pickHost: vi.fn(), pickerProps: {} })
}))

vi.mock('../../transport/connection/host-status-gates', () => ({
  useHostStatusGates: () => ({ hostCapabilities: [] })
}))

vi.mock('../../components/feedback/MobileStateView', () => ({
  MobileNoMatchState: (props: Record<string, unknown>) =>
    createElement('MobileNoMatchState', props),
  MobileStateView: (props: Record<string, unknown>) => createElement('MobileStateView', props)
}))

vi.mock('../../components/feedback/TransientToast', () => ({
  TransientToast: (props: Record<string, unknown>) => createElement('TransientToast', props),
  useTransientToast: () => ({ message: null, action: null, showToast: vi.fn() })
}))

vi.mock('../../components/nav-bar/NavBarButton', () => ({
  NavBarButton: (props: Record<string, unknown>) => createElement('NavBarButton', props)
}))

vi.mock('../../components/nav-bar/SheetHeader', () => ({
  SheetHeader: (props: Record<string, unknown>) => createElement('SheetHeader', props)
}))

vi.mock('../../components/controls/MobileSegmentedControl', () => ({
  MobileSegmentedControl: (props: Record<string, unknown>) =>
    createElement('MobileSegmentedControl', props)
}))

vi.mock('../../components/list/ListGroup', () => ({
  ListGroup: ({ children }: { children?: ReactNode }) => createElement('ListGroup', null, children),
  ListRow: (props: Record<string, unknown>) => createElement('ListRow', props)
}))

vi.mock('../../components/sheets/ActionSheetModal', () => ({
  ActionSheetModal: () => null
}))

vi.mock('../../components/sheets/PickerModal', () => ({
  PickerModal: () => null
}))

vi.mock('../../components/bottom-drawer/BottomDrawer', () => ({
  BottomDrawer: (props: Record<string, unknown> & { children?: ReactNode }) => {
    state.bottomDrawerProps.push(props)
    return createElement('BottomDrawer', props, props.visible ? props.children : null)
  },
  OptionPager: ({ main }: { main: ReactNode }) => createElement('OptionPager', null, main),
  useOptionPager: () => ({ page: null, open: vi.fn(), close: vi.fn(), forget: vi.fn() })
}))

vi.mock('../avatars/MobileBotAvatar', () => ({
  MobileBotAvatar: (props: Record<string, unknown>) => createElement('MobileBotAvatar', props)
}))

vi.mock('./MobileBotTasksDetailHost', () => ({
  MobileBotTasksDetailHost: (props: Record<string, unknown>) =>
    createElement('MobileBotTasksDetailHost', props)
}))

vi.mock('./MobileBotTaskRowActionSheet', () => ({
  MobileBotTaskRowActionSheet: () => null
}))

vi.mock('./MobileBotTasksGroupList', () => ({
  MobileBotTasksGroupList: () => null
}))

vi.mock('./use-all-mobile-bot-targets', () => ({
  useAllMobileBotTargets: () => ({
    targets: [],
    machines: [],
    connectedHosts: [],
    loading: false
  }),
  pickDefaultTaskBotTarget: () => null,
  readLastTaskBotKey: async () => null,
  saveLastTaskBotKey: async () => {}
}))

vi.mock('./use-mobile-bot-tasks-items', () => ({
  useMobileBotTasksItems: () => ({
    entries: [],
    readers: null,
    loading: false,
    reads: 0,
    bumpReads: vi.fn(),
    retryAll: vi.fn()
  })
}))

import { StyleSheet } from 'react-native'
import { MobileBotItemEditSheet } from '../items/MobileBotItemEditSheet'
import { MobileBotTasksFilterBar } from './MobileBotTasksFilterBar'
import { MobileBotTasksScreen } from './MobileBotTasksScreen'
import { MobileNewBotTaskSheet } from './MobileNewBotTaskSheet'

let tree: ReactTestRenderer | null = null

afterEach(() => {
  const current = tree
  tree = null
  if (current) {
    act(() => current.unmount())
  }
  state.isWideLayout = true
  state.insets = { top: 24, right: 0, bottom: 20, left: 0 }
  state.keyboardLift = 0
  state.bottomDrawerProps = []
})

describe('MobileBotTasksScreen unfolded Duo keyboard handling', () => {
  it('lifts the wide split detail pane, list scroll content, and toast above the iOS keyboard', () => {
    state.isWideLayout = true
    state.insets = { top: 24, right: 0, bottom: 20, left: 0 }
    state.keyboardLift = 316

    act(() => {
      tree = create(createElement(MobileBotTasksScreen))
    })

    const detailWrap = tree!.root.findByProps({ testID: 'mobile-bot-tasks-detail' })
    expect(StyleSheet.flatten(detailWrap.props.style)).toMatchObject({ paddingBottom: 336 })

    const listScroll = tree!.root
      .findAllByType('ScrollView' as never)
      .find((node) => node.props.horizontal !== true)
    expect(listScroll).toBeDefined()
    expect(
      StyleSheet.flatten(listScroll!.props.contentContainerStyle).paddingBottom
    ).toBeGreaterThan(336)

    const toast = tree!.root.findByType('TransientToast' as never)
    expect(toast.props.bottomInset).toBe(336)
  })

  it('keeps resting bottom safe-area inset when the keyboard is closed', () => {
    state.isWideLayout = true
    state.insets = { top: 24, right: 0, bottom: 20, left: 0 }
    state.keyboardLift = 0

    act(() => {
      tree = create(createElement(MobileBotTasksScreen))
    })

    const detailWrap = tree!.root.findByProps({ testID: 'mobile-bot-tasks-detail' })
    expect(StyleSheet.flatten(detailWrap.props.style)).toMatchObject({ paddingBottom: 20 })
  })

  it('keeps filter pills tappable while the search keyboard is open', () => {
    act(() => {
      tree = create(
        createElement(MobileBotTasksFilterBar, {
          searchQuery: 'duo',
          onChangeSearch: vi.fn(),
          statusFilter: 'all_open',
          onSelectStatus: vi.fn(),
          needsYouCount: 1,
          showBotPill: false,
          selectedBotName: null,
          onOpenBotPicker: vi.fn(),
          showMachinePill: false,
          selectedMachineName: null,
          onOpenMachinePicker: vi.fn()
        })
      )
    })

    const pillsScroll = tree!.root.findByType('ScrollView' as never)
    expect(pillsScroll.props.keyboardShouldPersistTaps).toBe('handled')
  })

  it('disables competing BottomDrawer outer scroll/drag wrappers on New Task and Edit Task sheets', () => {
    act(() => {
      tree = create(
        createElement(
          'View',
          null,
          createElement(MobileNewBotTaskSheet, {
            visible: true,
            onClose: vi.fn(),
            targets: []
          }),
          createElement(MobileBotItemEditSheet, {
            visible: true,
            item: null,
            botId: 'bot-1',
            client: null,
            hostName: 'Mac',
            onClose: vi.fn(),
            onSaved: vi.fn(),
            showToast: vi.fn()
          })
        )
      )
    })

    expect(state.bottomDrawerProps).toHaveLength(2)
    for (const drawerProps of state.bottomDrawerProps) {
      expect(drawerProps.fillAvailable).toBe(true)
      expect(drawerProps.contentScrollable).toBe(false)
      expect(drawerProps.dragContentToDismiss).toBe(false)
    }
  })
})
