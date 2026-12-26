import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createContext, createElement, useContext, type ReactNode } from 'react'
import { act, create } from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'
import PageRootLayout from '../../app/_layout.web'
import { SessionListLongPressProvider } from './session-list-long-press'
import { useSessionListLongPressAction } from './session-list-long-press-props'

const CanGoBackContext = createContext<boolean | undefined>(undefined)

const router = vi.hoisted(() => ({ dismissTo: vi.fn(), back: vi.fn() }))
const slotActionRef = vi.hoisted(() => ({ current: null as (() => void) | null }))

vi.mock('expo-router', () => ({
  Slot: () => {
    slotActionRef.current = useSessionListLongPressAction()
    return null
  },
  usePathname: () => '/h/host-1/session/wt-1',
  useGlobalSearchParams: () => ({ hostId: 'host-1' })
}))

vi.mock('./route-handoff', () => ({
  useRouteHandoff: () => {
    const canGoBack = useContext(CanGoBackContext)
    if (canGoBack === undefined) {
      throw new Error(
        '`useCanGoBack` was called from a component rendered outside the Expo Router root. Render the component inside `ExpoRoot`.'
      )
    }
    return router
  }
}))

vi.mock('react-native', () => ({
  View: ({ children }: { children?: ReactNode }) => createElement('View', null, children),
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  StyleSheet: { create: (styles: unknown) => styles }
}))

vi.mock('react-native-safe-area-context', () => {
  const FrameCtx = createContext({ x: 0, y: 0, width: 0, height: 0 })
  const InsetsCtx = createContext({ top: 0, right: 0, bottom: 0, left: 0 })
  return {
    SafeAreaFrameContext: FrameCtx,
    SafeAreaInsetsContext: InsetsCtx
  }
})

vi.mock('../layout/side-safe-area', () => ({
  SideSafeArea: ({ children }: { children?: ReactNode }) => children ?? null
}))

vi.mock('../components/detail-cards/detail-card-host', () => ({
  DetailCardHostProvider: ({ children }: { children?: ReactNode }) => children ?? null
}))

vi.mock('../transport/connection/client-context.web', () => ({
  usePageBridgeClient: () => ({
    onSafeAreaInsetsUpdate: () => () => {},
    getShellSession: () => null,
    notifySideStripCover: () => {}
  })
}))

vi.mock('../theme/themed-styles', () => ({
  themedStyleSheet: (fn: (colors: Record<string, string>) => unknown) => fn({ bgBase: '#000' }),
  useThemedStyles: (sheet: unknown) => sheet
}))

vi.mock('../layout/reserved-regions.web', () => ({
  usePageGeometry: () => ({ sideRail: false })
}))

vi.mock('../session/duo-rail-free-band', () => ({
  useDuoRailFreeBand: () => null
}))

vi.mock('../platform/haptics/haptics', () => ({
  triggerEdgeBump: vi.fn()
}))

describe('web SessionListLongPressProvider mount location', () => {
  it('throws when SessionListLongPressProvider renders outside ExpoRoot (CanGoBackContext)', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() => {
        act(() => {
          create(createElement(SessionListLongPressProvider, null, createElement('View')))
        })
      }).toThrow('`useCanGoBack` was called from a component rendered outside the Expo Router root')
    } finally {
      consoleError.mockRestore()
    }
  })

  it('mounts SessionListLongPressProvider inside PageRootLayout under ExpoRoot without throwing', () => {
    slotActionRef.current = null
    router.dismissTo.mockClear()

    let renderer: ReturnType<typeof create> | null = null
    expect(() => {
      act(() => {
        renderer = create(
          createElement(CanGoBackContext.Provider, { value: true }, createElement(PageRootLayout))
        )
      })
    }).not.toThrow()

    expect(slotActionRef.current).toBeTypeOf('function')
    act(() => {
      slotActionRef.current?.()
    })
    expect(router.dismissTo).toHaveBeenCalledExactlyOnceWith('/h/host-1')

    act(() => {
      renderer?.unmount()
    })
  })

  it('does not mount SessionListLongPressProvider in web-entry createRootProviders (outside ExpoRoot)', () => {
    const webEntrySource = readFileSync(resolve(__dirname, '../../web-entry/index.tsx'), 'utf8')
    expect(webEntrySource).not.toContain('SessionListLongPressProvider')
  })
})
