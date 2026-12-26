import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-router', () => ({
  usePathname: () => '/',
  useRouter: () => ({})
}))

import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { botHomeWorktreeId } from '../../bots/core/host-bots-read'
import type { BridgeRpcClient } from '../../mobile-web-shell/bridge/client-state/bridge-rpc-client-contract'
import {
  coordinateHostStackNavigation,
  HOST_SESSION_ROUTE,
  type HostStackRootNavigation,
  type HostStackRouter
} from '../../navigation/host-stack-navigation'
import { createRefusalReporter, handOffRoute, servedHere } from '../../navigation/route-handoff.web'
import { stringifyRouteHref, type RouterHref } from '../../navigation/route-href'
import { mobileSessionRouteTarget } from '../mobile-session-route'

const PAGE_ROUTES = ['/h/[hostId]', '/h/[hostId]/session/[worktreeId]'] as const

function makePageClient(documentPathname: string) {
  const notifyNavigate = vi.fn((_href: string, _replace?: boolean) => true)
  const client = {
    getShellSession: () => ({
      route: { pathname: documentPathname },
      pageRoutes: PAGE_ROUTES,
      pageRouteGrants: null,
      grants: { native: ['navigate'] }
    }),
    notifyNavigate
  } as unknown as BridgeRpcClient
  return { client, notifyNavigate }
}

function makeHostStackNavigation(currentHostId: string, currentWorktreeId: string) {
  const dispatch = vi.fn()
  const navigation: HostStackRootNavigation = {
    addListener: () => () => {},
    dispatch,
    getState: () => ({
      key: 'root',
      index: 0,
      routes: [
        {
          key: 'h-route',
          name: 'h',
          params: { hostId: currentHostId },
          state: {
            key: `host-stack-${currentHostId}`,
            index: 0,
            routes: [
              {
                key: 'session-1',
                name: HOST_SESSION_ROUTE,
                params: { hostId: currentHostId, worktreeId: currentWorktreeId }
              }
            ]
          }
        }
      ]
    })
  }
  return { navigation, dispatch }
}

function makeHandoffRouter(client: BridgeRpcClient) {
  const localPush = vi.fn()
  const localReplace = vi.fn()
  const report = createRefusalReporter()
  const router: HostStackRouter = {
    push: (href) => {
      if (handOffRoute(client, stringifyRouteHref(href as RouterHref), report, false) === 'local') {
        localPush(href)
      }
    },
    replace: (href) => {
      if (handOffRoute(client, stringifyRouteHref(href as RouterHref), report, true) === 'local') {
        localReplace(href)
      }
    }
  }
  return { router, localPush, localReplace }
}

describe('back-switcher cross-host navigation', () => {
  it('routes useOpenHostStackRoute through useRouteHandoff instead of direct expo-router useRouter', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/navigation/use-open-host-stack-route.ts'),
      'utf8'
    )
    expect(source).toContain('useRouteHandoff()')
    expect(source).not.toMatch(/import\s*\{[^}]*\buseRouter\b[^}]*\}\s*from\s*['"]expo-router['"]/)
  })

  it('keeps same-host and same-host-relayed routes local in servedHere while handing off other paired hosts', () => {
    const { client } = makePageClient('/h/host-studio/session/bot%3Afw_alpha')

    expect(servedHere(client, '/h/host-studio/session/bot%3Afw_beta?name=Beta')).toBe(true)
    expect(
      servedHere(
        client,
        '/h/host-studio/session/bot%3Afw_ha?name=HA%20Bot&executionHost=runtime%3Aorca-ha'
      )
    ).toBe(true)
    expect(
      servedHere(client, '/h/host-ha?open=%252Fh%252Fhost-ha%252Fsession%252Fbot%253Afw_ha')
    ).toBe(false)
    expect(servedHere(client, '/h/host-ha/session/bot%3Afw_ha?name=HA%20Bot')).toBe(false)
  })

  it('opens a bot on the same host directly on the in-page host stack', () => {
    const { client, notifyNavigate } = makePageClient('/h/host-studio/session/bot%3Afw_alpha')
    const { navigation, dispatch } = makeHostStackNavigation('host-studio', 'bot:fw_alpha')
    const { router, localPush } = makeHandoffRouter(client)

    const target = mobileSessionRouteTarget({
      hostId: 'host-studio',
      worktreeId: botHomeWorktreeId({ folderWorkspaceId: 'fw_beta' }),
      name: 'Beta Bot'
    })
    coordinateHostStackNavigation(null, navigation, router, 'host-studio', target, true)

    expect(dispatch).toHaveBeenCalledWith({
      type: 'PUSH',
      target: 'host-stack-host-studio',
      payload: target
    })
    expect(notifyNavigate).not.toHaveBeenCalled()
    expect(localPush).not.toHaveBeenCalled()
  })

  it('opens a bot on a relayed server through the same paired host on the in-page host stack', () => {
    const { client, notifyNavigate } = makePageClient('/h/host-studio/session/bot%3Afw_alpha')
    const { navigation, dispatch } = makeHostStackNavigation('host-studio', 'bot:fw_alpha')
    const { router, localPush } = makeHandoffRouter(client)

    const target = mobileSessionRouteTarget({
      hostId: 'host-studio',
      worktreeId: botHomeWorktreeId({ folderWorkspaceId: 'fw_ha' }),
      name: 'HA Bot',
      executionHost: 'runtime:orca-ha'
    })
    coordinateHostStackNavigation(null, navigation, router, 'host-studio', target, true)

    expect(dispatch).toHaveBeenCalledWith({
      type: 'PUSH',
      target: 'host-stack-host-studio',
      payload: target
    })
    expect(notifyNavigate).not.toHaveBeenCalled()
    expect(localPush).not.toHaveBeenCalled()
  })

  it('hands off a bot on a different direct paired host (Mac Studio -> orca-ha) to the native shell', () => {
    const { client, notifyNavigate } = makePageClient('/h/host-studio/session/bot%3Afw_alpha')
    const { navigation, dispatch } = makeHostStackNavigation('host-studio', 'bot:fw_alpha')
    const { router, localPush } = makeHandoffRouter(client)

    const target = mobileSessionRouteTarget({
      hostId: 'host-ha',
      worktreeId: botHomeWorktreeId({ folderWorkspaceId: 'fw_ha' }),
      name: 'HA Bot'
    })
    coordinateHostStackNavigation(null, navigation, router, 'host-ha', target, true)

    expect(dispatch).not.toHaveBeenCalled()
    expect(localPush).not.toHaveBeenCalled()
    expect(notifyNavigate).toHaveBeenCalledTimes(1)
    const handedOffHref = notifyNavigate.mock.calls[0]?.[0] ?? ''
    expect(handedOffHref.startsWith('/h/host-ha?open=')).toBe(true)
    const openParam = new URL(handedOffHref, 'orca-page://document').searchParams.get('open') ?? ''
    const openUrl = new URL(decodeURIComponent(openParam), 'orca-page://document')
    expect(openUrl.pathname).toBe('/h/host-ha/session/folder%3Afw_ha')
    expect(openUrl.searchParams.get('name')).toBe('HA Bot')
    expect(openUrl.searchParams.get('executionHost')).toBeNull()
  })

  it('hands off a bot in the reverse direction (orca-ha -> Mac Studio) to the native shell', () => {
    const { client, notifyNavigate } = makePageClient('/h/host-ha/session/bot%3Afw_ha')
    const { navigation, dispatch } = makeHostStackNavigation('host-ha', 'bot:fw_ha')
    const { router, localPush } = makeHandoffRouter(client)

    const target = mobileSessionRouteTarget({
      hostId: 'host-studio',
      worktreeId: botHomeWorktreeId({ folderWorkspaceId: 'fw_alpha' }),
      name: 'Studio Bot'
    })
    coordinateHostStackNavigation(null, navigation, router, 'host-studio', target, true)

    expect(dispatch).not.toHaveBeenCalled()
    expect(localPush).not.toHaveBeenCalled()
    expect(notifyNavigate).toHaveBeenCalledTimes(1)
    const handedOffHref = notifyNavigate.mock.calls[0]?.[0] ?? ''
    expect(handedOffHref.startsWith('/h/host-studio?open=')).toBe(true)
    const openParam = new URL(handedOffHref, 'orca-page://document').searchParams.get('open') ?? ''
    const openUrl = new URL(decodeURIComponent(openParam), 'orca-page://document')
    expect(openUrl.pathname).toBe('/h/host-studio/session/folder%3Afw_alpha')
    expect(openUrl.searchParams.get('name')).toBe('Studio Bot')
    expect(openUrl.searchParams.get('executionHost')).toBeNull()
  })

  it('hands off a relayed bot on a different paired host preserving executionHost', () => {
    const { client, notifyNavigate } = makePageClient('/h/host-studio/session/bot%3Afw_alpha')
    const { navigation, dispatch } = makeHostStackNavigation('host-studio', 'bot:fw_alpha')
    const { router, localPush } = makeHandoffRouter(client)

    const target = mobileSessionRouteTarget({
      hostId: 'host-ha',
      worktreeId: botHomeWorktreeId({ folderWorkspaceId: 'fw_mbp' }),
      name: 'MBP Bot',
      executionHost: 'runtime:macbook-pro-2026'
    })
    expect(LOCAL_EXECUTION_HOST_ID).toBe('local')
    coordinateHostStackNavigation(null, navigation, router, 'host-ha', target, true)

    expect(dispatch).not.toHaveBeenCalled()
    expect(localPush).not.toHaveBeenCalled()
    expect(notifyNavigate).toHaveBeenCalledTimes(1)
    const handedOffHref = notifyNavigate.mock.calls[0]?.[0] ?? ''
    expect(handedOffHref.startsWith('/h/host-ha?open=')).toBe(true)
    const openParam = new URL(handedOffHref, 'orca-page://document').searchParams.get('open') ?? ''
    const openUrl = new URL(decodeURIComponent(openParam), 'orca-page://document')
    expect(openUrl.pathname).toBe('/h/host-ha/session/folder%3Afw_mbp')
    expect(openUrl.searchParams.get('name')).toBe('MBP Bot')
    expect(openUrl.searchParams.get('executionHost')).toBe('runtime:macbook-pro-2026')
  })
})
