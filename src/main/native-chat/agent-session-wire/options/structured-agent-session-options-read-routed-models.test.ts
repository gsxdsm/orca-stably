import { describe, expect, it, vi } from 'vitest'
import { acpStructuredAgentDefinition } from '../../../acp/session/acp-structured-agent-definitions'
import { HERMES_LAUNCH_SPEC } from '../../../hermes/hermes-acp-launch-spec'
import {
  normalizeAgentModelRouteSources,
  normalizeAgentModelRoutes,
  routesFromLiveModels
} from '../../../../shared/agent-launch/model-routes/agent-model-routes'
import { agentSessionConversationView } from '../../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { pickAgentSessionOption } from '../../../runtime/agent-session/records/agent-session-record-options'
import { agentSessionRecordFixture } from '../../testing/agent-session-record-test-fixture'
import type { StructuredAgentSessionMutationContext } from '../operations/structured-agent-session-mutation-context'
import type { StructuredAgentSessionLiveOptions } from './structured-agent-session-option-models'
import { readStructuredAgentSessionOptions } from './structured-agent-session-options-read'

const sources = normalizeAgentModelRouteSources([
  {
    id: 'omlx-splash',
    label: 'oMLX Splash',
    baseUrl: 'http://127.0.0.1:8000',
    agents: ['hermes'],
    command: '/opt/omlx-agent {agent} --route-model={model}',
    efforts: ['low', 'medium', 'high']
  },
  {
    id: 'omniroute',
    label: 'OmniRoute',
    baseUrl: 'http://127.0.0.1:8080',
    agents: ['hermes'],
    command: '/opt/omni-agent {agent} --route-model={model}'
  }
])

const [omlxSource, omniSource] = sources

const routeSettings = {
  agentModelRoutes: normalizeAgentModelRoutes(
    routesFromLiveModels([
      {
        source: omlxSource!,
        models: [
          { id: 'NemoChonk-Nano-95B', shadows: ['mlx-community/NemoChonk-Nano-95B'] },
          { id: 'Qwen3.8-30B' }
        ]
      },
      {
        source: omniSource!,
        models: [{ id: 'omni-pro' }]
      }
    ])
  )
}

const liveRoutedIds = new Set(['NemoChonk-Nano-95B', 'Qwen3.8-30B', 'omni-pro'])

vi.mock('../../../agent-launch/model-routes/agent-model-route-store', () => ({
  agentModelRouteSettings: () => routeSettings,
  agentModelRouteLiveSync: () => ({
    liveModels: async () => liveRoutedIds,
    lastLiveModels: () => liveRoutedIds
  })
}))

import { recordStructuredAgentSessionOptionIntent } from './structured-agent-session-option-intent'

const hermesDefinition = acpStructuredAgentDefinition(HERMES_LAUNCH_SPEC)

function hermesSessionRecord(model: string) {
  return agentSessionRecordFixture({
    sessionId: 'session-1',
    provider: 'hermes',
    accountHome: { variable: 'CODEX_HOME', path: '/homes/a' },
    providerHandleChain: [],
    location: { executionHostId: 'local', wslDistro: null },
    options: { model }
  })
}

async function readLiveHermesOptions(model: string, live: StructuredAgentSessionLiveOptions) {
  const sessionId = 'session-1'
  const record = hermesSessionRecord(model)
  const conversation = {
    child: { fence: 2, phase: 'ready' },
    params: { provider: record.provider },
    journal: {
      reads: {
        cursor: async () => 0,
        usageLimitCut: async () => null,
        optionsContext: async () => ({ floor: null, goalSource: { goal: null, row: null } })
      },
      inputOrder: { hasInputs: () => false },
      physicalCursor: () => ({ epoch: 'epoch-1', sequence: 0 }),
      visitItems: () => {},
      wroteBeforeOpen: () => false,
      submissions: () => []
    }
  }
  const controller = new AbortController()
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the real reader accesses only these injected ports; no provider process is launched.
  const context = {
    deps: {
      adapter: { readOptions: async () => live },
      agents: {
        definition: () => hermesDefinition,
        capabilities: () => hermesDefinition.capabilities
      },
      store: {
        getRecord: () => record,
        getConversation: () => agentSessionConversationView(record),
        requireWritableRecord: () => record
      },
      modelCatalog: {
        captureRead: () => ({
          retirement: 0,
          controller,
          signal: controller.signal,
          current: () => !controller.signal.aborted
        }),
        read: async () => ({
          origin: 'probe' as const,
          fetchedAt: 1,
          models: [{ id: model, label: 'Model', isDefault: false, efforts: [] }]
        })
      }
    },
    serialize: (_sessionId: string, task: () => Promise<unknown>) => task(),
    openConversation: async () => conversation,
    conversation: async () => conversation,
    sessions: new Map([[sessionId, conversation]])
  } as unknown as StructuredAgentSessionMutationContext
  return readStructuredAgentSessionOptions(context, sessionId, { readsWithoutModel: true })
}

describe('live ACP Hermes routed models', () => {
  it('merges live routed models into live Hermes options without duplicates while preserving current selection', async () => {
    const result = await readLiveHermesOptions('NemoChonk-Nano-95B', {
      models: [
        {
          id: 'anthropic/claude-sonnet-4-6',
          label: 'Claude Sonnet 4.6',
          isDefault: true,
          efforts: []
        },
        { id: 'NemoChonk-Nano-95B', label: 'NemoChonk-Nano-95B', isDefault: false, efforts: [] },
        {
          id: 'custom:omlx:mlx-community/NemoChonk-Nano-95B',
          label: 'Shadowed NemoChonk',
          isDefault: false,
          efforts: []
        }
      ],
      listedModelIds: [
        'anthropic/claude-sonnet-4-6',
        'NemoChonk-Nano-95B',
        'custom:omlx:mlx-community/NemoChonk-Nano-95B'
      ],
      current: { model: 'NemoChonk-Nano-95B', confirmed: ['model'] }
    })

    expect(result.models.map((row) => row.id)).toEqual([
      'anthropic/claude-sonnet-4-6',
      'NemoChonk-Nano-95B',
      'Qwen3.8-30B',
      'omni-pro'
    ])
    expect(
      result.models.find((row) => row.id === 'Qwen3.8-30B')?.efforts.map((e) => e.value)
    ).toEqual(['low', 'medium', 'high'])
    expect(result.listedModelIds).toEqual([
      'anthropic/claude-sonnet-4-6',
      'NemoChonk-Nano-95B',
      'Qwen3.8-30B',
      'omni-pro'
    ])
    expect(result.current).toMatchObject({
      model: 'NemoChonk-Nano-95B',
      acceptedInputSources: { model: 'saved' },
      confirmed: ['model']
    })
  })

  it('keeps crossesAgentModelRoute safety intact for live Hermes model picks', async () => {
    let record = hermesSessionRecord('NemoChonk-Nano-95B')
    type OptionIntentContext = Parameters<typeof recordStructuredAgentSessionOptionIntent>[0]
    type OptionIntentTurn = Parameters<typeof recordStructuredAgentSessionOptionIntent>[1]
    const context = {
      deps: {
        adapter: {},
        store: {
          getRecord: () => record,
          replaceSessionOptions: async () => record,
          updateRecord: async (
            _sessionId: string,
            command: Parameters<OptionIntentContext['deps']['store']['updateRecord']>[1]
          ) => {
            if (command.kind === 'pick-option') {
              const picked = pickAgentSessionOption(record, command.args)
              record = { ...record, options: { ...picked.options } }
            }
            return record
          }
        },
        agents: {
          definition: () => hermesDefinition
        }
      },
      startFlights: {
        get: () => undefined
      }
    } as unknown as OptionIntentContext
    const ctx = {
      sessionId: 'session-1',
      fence: record.lease.runtimeFence,
      journal: {
        reads: {
          input: async () => ({})
        }
      },
      publish: () => {},
      now: () => 100
    } as unknown as OptionIntentTurn

    // Same route source (omlx-splash): allowed.
    const sameSource = await recordStructuredAgentSessionOptionIntent(context, ctx, {
      key: 'model',
      value: 'Qwen3.8-30B'
    })
    expect(sameSource.ok).toBe(true)
    expect(record.options?.model).toBe('Qwen3.8-30B')

    // Different route source (omniroute): refused.
    const otherSource = await recordStructuredAgentSessionOptionIntent(context, ctx, {
      key: 'model',
      value: 'omni-pro'
    })
    expect(otherSource.ok).toBe(false)
    if (!otherSource.ok) {
      expect(otherSource.refusal.message).toContain('another server')
    }

    // Unrouted live model from a routed session: refused.
    const unrouted = await recordStructuredAgentSessionOptionIntent(context, ctx, {
      key: 'model',
      value: 'anthropic/claude-sonnet-4-6'
    })
    expect(unrouted.ok).toBe(false)
    if (!unrouted.ok) {
      expect(unrouted.refusal.message).toContain('another server')
    }
  })
})
