import { afterEach, describe, expect, it } from 'vitest'
import { routesFromLiveModels } from '../../../../shared/agent-launch/model-routes/agent-model-routes'
import {
  agentSessionWriteNoticeEnglish,
  agentSessionWriteNoticeParts
} from '../../../../shared/agent-session/failures/agent-session-refusal-notice'
import { agentSessionRefusalFailure } from '../../../../shared/agent-session/failures/agent-session-write-failure'
import { bindAgentModelRouteStore } from '../../../agent-launch/model-routes/agent-model-route-store'
import type { AgentSessionRecordStore } from '../../../runtime/agent-session/records/agent-session-record-store'
import { recordStructuredAgentSessionOptionIntent } from './structured-agent-session-option-intent'

type AgentSessionRecord = NonNullable<ReturnType<AgentSessionRecordStore['getRecord']>>

const ROUTE_CROSSED_MESSAGE =
  'This model runs on another server than this chat. Start a new chat to use it.'

const omlxSplashSource = {
  id: 'omlx-splash',
  label: 'oMLX Splash',
  baseUrl: 'http://127.0.0.1:8000',
  agents: ['claude' as const],
  command: '/opt/omlx-agent {agent} {model}'
}

const rapidMlxSource = {
  id: 'rapid-mlx',
  label: 'Rapid-MLX',
  baseUrl: 'http://127.0.0.1:7659',
  agents: ['claude' as const],
  command: '/opt/rapid-agent {agent} {model}'
}

function makeDeps(
  record: AgentSessionRecord
): Parameters<typeof recordStructuredAgentSessionOptionIntent>[0] {
  let current = record
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: minimal test double covering getRecord, adapter, startFlights, and pick-option updateRecord.
  return {
    deps: {
      store: {
        getRecord: () => current,
        replaceSessionOptions: async () => current,
        updateRecord: async (
          _sessionId: string,
          mutation: { kind: string; args?: { key: string; value: string } }
        ) => {
          if (mutation.kind === 'pick-option' && mutation.args) {
            current = {
              ...current,
              options: { ...current.options, [mutation.args.key]: mutation.args.value }
            }
          }
          return current
        }
      },
      agents: {
        definition: () => ({
          restingOptions: { acceptsKey: (key: string) => key === 'model' }
        })
      },
      adapter: {},
      catalogs: {}
    },
    startFlights: new Map()
  } as unknown as Parameters<typeof recordStructuredAgentSessionOptionIntent>[0]
}

function makeCtx(): Parameters<typeof recordStructuredAgentSessionOptionIntent>[1] {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: minimal turn context fixture covering the fields recordStructuredAgentSessionOptionIntent reads.
  return {
    sessionId: 'sess-1',
    fence: 1,
    journal: {
      reads: {
        input: async () => ({ submission: undefined })
      }
    },
    publish: () => {},
    now: () => 1000
  } as unknown as Parameters<typeof recordStructuredAgentSessionOptionIntent>[1]
}

function makeRecord(overrides: { model?: string; started?: boolean }): AgentSessionRecord {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: minimal record fixture covering the fields recordStructuredAgentSessionOptionIntent reads.
  return {
    sessionId: 'sess-1',
    provider: 'claude',
    lease: { runtimeFence: 1 },
    options: overrides.model ? { model: overrides.model } : {},
    providerHandleChain: overrides.started
      ? [{ handle: { kind: 'claude', nativeId: 'conv-1' } }]
      : []
  } as unknown as AgentSessionRecord
}

describe('recordStructuredAgentSessionOptionIntent model route guard', () => {
  afterEach(() => {
    bindAgentModelRouteStore({
      getSettings: () => ({ agentModelRoutes: {} }),
      updateSettings: () => {}
    })
  })

  it('allows unstarted chats to switch from a disappeared route to a live routed model and between routes', async () => {
    const agentModelRoutes = routesFromLiveModels([
      { source: omlxSplashSource, models: [{ id: 'qwen4-35b' }] },
      { source: rapidMlxSource, models: [{ id: 'qwen3.8-70b' }] }
    ])
    bindAgentModelRouteStore({
      getSettings: () => ({ agentModelRoutes }),
      updateSettings: () => {}
    })

    // Previous model came from a stopped server (routeEndpoint === undefined).
    const deps = makeDeps(makeRecord({ model: 'stopped-splash-model', started: false }))
    const ctx = makeCtx()

    const toLive = await recordStructuredAgentSessionOptionIntent(deps, ctx, {
      key: 'model',
      value: 'qwen4-35b'
    })
    expect(toLive.ok).toBe(true)

    const betweenRoutes = await recordStructuredAgentSessionOptionIntent(deps, ctx, {
      key: 'model',
      value: 'qwen3.8-70b'
    })
    expect(betweenRoutes.ok).toBe(true)
  })

  it('refuses started chats crossing routes with modelRouteCrossed and surfaces specific refusal text', async () => {
    const agentModelRoutes = routesFromLiveModels([
      { source: omlxSplashSource, models: [{ id: 'qwen4-35b' }, { id: 'qwen4-35b-uncensored' }] },
      { source: rapidMlxSource, models: [{ id: 'qwen3.8-70b' }] }
    ])
    bindAgentModelRouteStore({
      getSettings: () => ({ agentModelRoutes }),
      updateSettings: () => {}
    })

    const ctx = makeCtx()

    // Started chat pinned to a disappeared route -> live routed model: refused with modelRouteCrossed.
    const fromDisappeared = await recordStructuredAgentSessionOptionIntent(
      makeDeps(makeRecord({ model: 'stopped-splash-model', started: true })),
      ctx,
      { key: 'model', value: 'qwen4-35b' }
    )
    expect(fromDisappeared.ok).toBe(false)
    if (!fromDisappeared.ok) {
      expect(fromDisappeared.refusal.code).toBe('agent_session_operation_invalid')
      expect(fromDisappeared.refusal.details).toEqual({ reason: 'modelRouteCrossed' })
      expect(
        agentSessionWriteNoticeEnglish(
          agentSessionWriteNoticeParts(
            agentSessionRefusalFailure(fromDisappeared.refusal),
            'option'
          )
        )
      ).toBe(ROUTE_CROSSED_MESSAGE)
    }

    // Started chat crossing between two live route sources: refused with modelRouteCrossed.
    const acrossRoutes = await recordStructuredAgentSessionOptionIntent(
      makeDeps(makeRecord({ model: 'qwen4-35b', started: true })),
      ctx,
      { key: 'model', value: 'qwen3.8-70b' }
    )
    expect(acrossRoutes.ok).toBe(false)
    if (!acrossRoutes.ok) {
      expect(acrossRoutes.refusal.details).toEqual({ reason: 'modelRouteCrossed' })
      expect(
        agentSessionWriteNoticeEnglish(
          agentSessionWriteNoticeParts(agentSessionRefusalFailure(acrossRoutes.refusal), 'option')
        )
      ).toBe(ROUTE_CROSSED_MESSAGE)
    }

    // Started chat switching within the same route source: still allowed.
    const sameSource = await recordStructuredAgentSessionOptionIntent(
      makeDeps(makeRecord({ model: 'qwen4-35b', started: true })),
      ctx,
      { key: 'model', value: 'qwen4-35b-uncensored' }
    )
    expect(sameSource.ok).toBe(true)
  })
})
