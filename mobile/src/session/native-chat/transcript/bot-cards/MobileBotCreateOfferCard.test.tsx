import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, useEffect, useState, type ReactNode } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BOTS_REMOTE_OFFER_ACCEPT_RUNTIME_CAPABILITY } from '../../../../../../src/shared/bot-runtime-capabilities'
import type { BotCreateOfferRecord } from '../../../../../../src/shared/bots/create/bot-proposal'
import type { PhoneBot } from '../../../../bots/core/host-bots-operations'
import { publishHostBots } from '../../../../bots/core/host-bot-store'
import { createFakeRpcClient } from '../../../../mobile-web-shell/test-support/bridge-host-test-fakes'
import { MobileBotCreateOfferCard } from './MobileBotCreateOfferCard'
import {
  MobileBotCardHostContext,
  type MobileBotCardHost,
  type MobileBotCardRemoteDestination
} from './mobile-bot-card-host'

const { routeCapabilities } = vi.hoisted(() => ({
  routeCapabilities: new Set<string>()
}))

vi.mock('../../../../worktree/execution-hosts/use-route-capability', () => ({
  useRouteCapability: (capability: string) => routeCapabilities.has(capability)
}))
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() }
}))
vi.mock('expo-constants', () => ({
  default: { deviceName: 'Test iPhone' }
}))
vi.mock('../../../../bots/create/MobileNewBotPickers', () => ({
  useNewBotAgentChoices: (
    client:
      | Parameters<
          typeof import('../../../../bots/create/new-bot-host-reads').readOfferAgentChoices
        >[0]
      | null,
    read: (
      client: Parameters<
        typeof import('../../../../bots/create/new-bot-host-reads').readOfferAgentChoices
      >[0]
    ) => Promise<unknown>
  ) => {
    const [answer, setAnswer] = useState<{ client: unknown; choices: unknown } | null>(null)
    useEffect(() => {
      if (!client) {
        return
      }
      let live = true
      void read(client).then((choices) => {
        if (live) {
          setAnswer({ client, choices })
        }
      })
      return () => {
        live = false
      }
    }, [client, read])
    return answer && answer.client === client ? answer.choices : null
  }
}))
vi.mock('react-native', () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => Promise.resolve(false),
    addEventListener: () => ({ remove: () => {} })
  },
  ActivityIndicator: 'ActivityIndicator',
  BackHandler: { addEventListener: () => ({ remove: () => {} }) },
  Keyboard: { addListener: () => ({ remove: () => {} }), dismiss: () => {} },
  Modal: 'Modal',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  Text: 'Text',
  View: 'View',
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios },
  useColorScheme: () => 'dark',
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  Appearance: { getColorScheme: () => 'dark', addChangeListener: () => ({ remove: () => {} }) }
}))
vi.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = {}
  const proxy: unknown = new Proxy(chain, {
    get: () => () => proxy
  })
  return {
    Gesture: proxy,
    GestureDetector: ({ children }: { children?: unknown }) => children ?? null,
    GestureHandlerRootView: 'GestureHandlerRootView'
  }
})
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 })
}))
vi.mock('react-native-reanimated', () => ({
  default: {
    View: 'AnimatedView',
    ScrollView: 'AnimatedScrollView',
    createAnimatedComponent: (c: unknown) => c
  },
  ReduceMotion: { Never: 'never', Always: 'always', System: 'system' },
  runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
  useSharedValue: (v: unknown) => ({ value: v }),
  useAnimatedStyle: () => ({}),
  useAnimatedScrollHandler: () => () => {},
  withTiming: (v: unknown, _config?: unknown, cb?: (finished: boolean) => void) => {
    cb?.(true)
    return v
  },
  withRepeat: (v: unknown) => v,
  cancelAnimation: () => {},
  cubicBezier: () => 'cubic-bezier(0,0,1,1)',
  Easing: { linear: (v: number) => v, bezier: () => (v: number) => v }
}))
vi.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_, name) => String(name), has: () => true })
)
vi.mock('../../../../bots/avatars/MobileBotAvatar', () => ({
  MobileBotAvatar: 'MobileBotAvatar'
}))
vi.mock('../../../../components/icons/MobileAgentIcon', () => ({
  MobileAgentIcon: 'MobileAgentIcon'
}))
vi.mock('../../../../components/bottom-drawer/second-tap-guard', () => ({
  useHoldTaps: () => () => {},
  useReadBeforePress: () => () => true
}))
vi.mock('../messages/MobileNativeChatEventSheet', () => ({
  MobileNativeChatEventSheet: ({ visible, children }: { visible: boolean; children?: ReactNode }) =>
    createElement('MobileNativeChatEventSheet', { visible }, visible ? children : null)
}))

const DEST_INSTALLATION_ID = '7c2beebf-b9a1-464b-b813-60b1ef0dc46e'
const SOURCE_INSTALLATION_ID = '11111111-1111-4111-8111-111111111111'
const ATTEMPT_ID = '22222222-2222-4222-8222-222222222222'
const DIGEST = 'a'.repeat(64)

const proposerBot: PhoneBot = {
  id: 'bot-central',
  name: 'Central Command',
  folder: 'central-command',
  folderWorkspaceId: 'fw-central',
  avatar: null,
  avatarColor: undefined,
  avatarOutfit: undefined,
  paused: false,
  agent: 'antigravity',
  permissionMode: undefined,
  launch: undefined,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  slackApps: undefined,
  linear: null,
  linearWorkspaces: undefined,
  github: null,
  google: undefined,
  lookAround: undefined,
  tidyUp: undefined,
  skillProjects: undefined,
  itemsStale: undefined,
  cancelledWaits: undefined,
  chatSessionId: 'chat-1',
  chatStartedAt: undefined,
  offerAnswers: undefined,
  acceptedOffers: undefined,
  shareViewer: undefined,
  sharedFrom: undefined,
  createdAt: 1,
  updatedAt: 1
}

const remoteOffer: BotCreateOfferRecord = {
  botId: proposerBot.id,
  offerId: 'offer-multica',
  offeredAt: 1797522715035,
  proposal: {
    name: 'Multica Coordinator',
    purpose: 'Coordinate Multica workspace, issues, and runs.',
    agent: 'antigravity',
    launch: { model: 'gemini-4-neon' },
    mascot: 'T1',
    destination: {
      version: 1,
      installationId: DEST_INSTALLATION_ID,
      label: 'orca-ha'
    }
  }
}

const localOffer: BotCreateOfferRecord = {
  botId: proposerBot.id,
  offerId: 'offer-local',
  offeredAt: 1797522715035,
  proposal: {
    name: 'Local Helper',
    purpose: 'Help locally on Mac Studio.',
    agent: 'antigravity'
  }
}

let tree: ReactTestRenderer | null = null
beforeEach(() => {
  routeCapabilities.clear()
  routeCapabilities.add(BOTS_REMOTE_OFFER_ACCEPT_RUNTIME_CAPABILITY)
})
afterEach(() => {
  act(() => tree?.unmount())
  tree = null
})

const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

function mountCard(options: {
  offer: BotCreateOfferRecord
  cardId: string
  destination?: MobileBotCardRemoteDestination | null
}) {
  const sourceClient = createFakeRpcClient()
  publishHostBots('paired:local', { bots: [proposerBot], hideBotCreated: false })
  if (options.destination) {
    publishHostBots(options.destination.hostKey, { bots: [], hideBotCreated: false })
  }
  const host: MobileBotCardHost = {
    client: sourceClient,
    hostKey: 'paired:local',
    pairedHostId: 'paired',
    hostLabel: 'Mac Studio',
    openBotChat: () => {},
    openBotHome: () => {},
    editOffer: () => {},
    resolveRemoteDestination: () => options.destination ?? null
  }
  const queryClient = new QueryClient()
  act(() => {
    tree = create(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MobileBotCardHostContext.Provider,
          { value: host },
          createElement(MobileBotCreateOfferCard, {
            offer: options.offer,
            cardId: options.cardId,
            fallback: 'fallback text',
            fontScale: 1
          })
        )
      )
    )
  })
  return sourceClient
}

const pill = (label: string) =>
  tree!.root.findAll(
    (node) => node.props.label === label && typeof node.props.onPress === 'function'
  )[0]

const treeText = () => JSON.stringify(tree!.toJSON())

describe('MobileBotCreateOfferCard', () => {
  it('renders Edit and Create bot buttons on a remote-destination offer and settles reserve -> create -> settle', async () => {
    const destClient = createFakeRpcClient()
    const destination: MobileBotCardRemoteDestination = {
      executionHost: 'runtime:orca-ha',
      hostKey: 'paired:runtime:orca-ha',
      label: 'orca-ha',
      client: destClient,
      openBotHome: vi.fn()
    }
    const sourceClient = mountCard({ offer: remoteOffer, cardId: 'remote-1', destination })

    // Resolve initial reservation check (null = open) and destination agentChoices.
    const reservationReq = sourceClient.requests.find((r) => r.method === 'bots.offer.reservation')
    expect(reservationReq).toBeDefined()
    reservationReq!.resolve({ id: 'r1', ok: true, result: null })

    const choicesReq = destClient.requests.find((r) => r.method === 'bots.agentChoices')
    expect(choicesReq).toBeDefined()
    choicesReq!.resolve({ id: 'c1', ok: true, result: { agents: ['antigravity', 'claude'] } })
    await flush()

    const createBtn = pill('Create bot')
    expect(createBtn).toBeDefined()
    expect(createBtn.props.disabled).toBe(false)

    // Opening details exposes the Edit button in the sheet.
    const detailsTrigger = tree!.root.find(
      (node) =>
        node.props.accessibilityHint === 'Details' && typeof node.props.onPress === 'function'
    )
    act(() => {
      detailsTrigger.props.onPress()
    })
    const editBtn = pill('Edit')
    expect(editBtn).toBeDefined()
    expect(editBtn.props.disabled).toBe(false)

    // Tap Create bot -> reserve on source -> create on destination -> settle on source.
    act(() => {
      createBtn.props.onPress()
    })
    await flush()

    const reserveReq = sourceClient.requests.find((r) => r.method === 'bots.offer.reserve')
    expect(reserveReq).toBeDefined()
    const reservation = {
      offer: { botId: proposerBot.id, offerId: remoteOffer.offerId },
      sourceInstallationId: SOURCE_INSTALLATION_ID,
      destinationInstallationId: DEST_INSTALLATION_ID,
      attemptId: ATTEMPT_ID,
      digest: DIGEST
    }
    reserveReq!.resolve({ id: 'r2', ok: true, result: { reservation } })
    await flush()

    const createReq = destClient.requests.find((r) => r.method === 'bots.offer.create')
    expect(createReq).toBeDefined()
    const receipt = { reservation, result: { state: 'created', botId: 'bot-multica-1' } }
    createReq!.resolve({ id: 'c2', ok: true, result: receipt })
    await flush()

    const settleReq = sourceClient.requests.find((r) => r.method === 'bots.offer.settle')
    expect(settleReq).toBeDefined()
    settleReq!.resolve({
      id: 'r3',
      ok: true,
      result: { reservation, result: { state: 'created', botId: 'bot-multica-1' } }
    })
    await flush()

    expect(treeText()).toContain('Created')
    expect(pill('Create bot')).toBeUndefined()
  })

  it('keeps Create bot visible when reservation read fails with not available to mobile clients', async () => {
    const destClient = createFakeRpcClient()
    const destination: MobileBotCardRemoteDestination = {
      executionHost: 'runtime:orca-ha',
      hostKey: 'paired:runtime:orca-ha',
      label: 'orca-ha',
      client: destClient,
      openBotHome: vi.fn()
    }
    const sourceClient = mountCard({
      offer: remoteOffer,
      cardId: 'remote-legacy-allowlist',
      destination
    })

    const reservationReq = sourceClient.requests.find((r) => r.method === 'bots.offer.reservation')
    reservationReq!.resolve({
      id: 'r1',
      ok: false,
      error: {
        code: 'not_permitted',
        message: "Method 'bots.offer.reservation' is not available to mobile clients"
      }
    })
    const choicesReq = destClient.requests.find((r) => r.method === 'bots.agentChoices')
    choicesReq!.resolve({ id: 'c1', ok: true, result: { agents: ['antigravity'] } })
    await flush()

    const createBtn = pill('Create bot')
    expect(createBtn).toBeDefined()
    expect(createBtn.props.disabled).toBe(false)
  })

  it('disables Create bot and shows unreachable warning when remote destination is offline', async () => {
    const sourceClient = mountCard({
      offer: remoteOffer,
      cardId: 'remote-offline',
      destination: null
    })
    const reservationReq = sourceClient.requests.find((r) => r.method === 'bots.offer.reservation')
    reservationReq?.resolve({ id: 'r1', ok: true, result: null })
    await flush()

    const createBtn = pill('Create bot')
    expect(createBtn).toBeDefined()
    expect(createBtn.props.disabled).toBe(true)
    expect(treeText()).toContain('Can’t reach orca-ha')
  })

  it('falls back to desktop-only card when proposing host lacks remote offer accept capability', async () => {
    routeCapabilities.clear()
    mountCard({ offer: remoteOffer, cardId: 'remote-no-cap', destination: null })
    await flush()

    expect(pill('Create bot')).toBeUndefined()
    expect(treeText()).toContain('Update the proposing server and open this chat on desktop.')
  })

  it('still renders Edit and Create bot for same-host offers', async () => {
    const sourceClient = mountCard({ offer: localOffer, cardId: 'local-1' })
    const choicesReq = sourceClient.requests.find((r) => r.method === 'bots.agentChoices')
    choicesReq?.resolve({ id: 'c1', ok: true, result: { agents: ['antigravity'] } })
    await flush()

    const createBtn = pill('Create bot')
    expect(createBtn).toBeDefined()
    expect(createBtn.props.disabled).toBe(false)

    const detailsTrigger = tree!.root.find(
      (node) =>
        node.props.accessibilityHint === 'Details' && typeof node.props.onPress === 'function'
    )
    act(() => {
      detailsTrigger.props.onPress()
    })
    expect(pill('Edit')).toBeDefined()
  })
})
