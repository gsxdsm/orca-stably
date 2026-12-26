import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionConfigOption } from '../acp/generated/acp-protocol.generated'
import {
  mapGooseEffortToReasoningEffort,
  type GooseCustomProviderConfig
} from './goose-custom-provider-config'
import { enrichGooseConfigOptions } from './goose-custom-provider-options'
import {
  injectReasoningEffortIntoPayload,
  startGooseEffortProxyServer,
  wrapGooseAcpConnection
} from './goose-custom-provider-effort-proxy'

function makeProvider(): GooseCustomProviderConfig {
  return {
    providerName: 'custom_omniroute',
    configPath: '/tmp/custom_omniroute.json',
    engine: 'openai',
    baseUrl: 'https://omniroute.lab.fsn11.net/v1/chat/completions',
    isOpenAiCompatible: true,
    raw: {},
    hasReasoningModels: true,
    hasModelLabels: true,
    modelsByName: new Map([
      [
        'local-smart',
        {
          name: 'local-smart',
          displayName: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B)',
          description: 'Local Mac Studio stack',
          reasoning: true
        }
      ],
      [
        'plain-model',
        {
          name: 'plain-model',
          displayName: 'Plain Model',
          reasoning: false
        }
      ]
    ])
  }
}

function makeRawConfigOptions(
  model = 'local-smart',
  effortValues = ['off']
): SessionConfigOption[] {
  return [
    {
      id: 'provider',
      name: 'Provider',
      type: 'select',
      currentValue: 'custom_omniroute',
      options: [{ value: 'custom_omniroute', name: 'OmniRoute' }]
    },
    {
      id: 'model',
      name: 'Model',
      category: 'model',
      type: 'select',
      currentValue: model,
      options: [
        { value: 'local-smart', name: 'local-smart' },
        { value: 'plain-model', name: 'plain-model' }
      ]
    },
    {
      id: 'thinking_effort',
      name: 'Thinking effort',
      category: 'thought_level',
      type: 'select',
      currentValue: effortValues[0] ?? 'off',
      options: effortValues.map((value) => ({ value, name: value }))
    }
  ]
}

describe('goose custom provider config enrichment', () => {
  it('maps Goose effort levels to OpenAI reasoning_effort values', () => {
    expect(mapGooseEffortToReasoningEffort('off')).toBe('none')
    expect(mapGooseEffortToReasoningEffort('low')).toBe('low')
    expect(mapGooseEffortToReasoningEffort('medium')).toBe('medium')
    expect(mapGooseEffortToReasoningEffort('high')).toBe('high')
    expect(mapGooseEffortToReasoningEffort('max')).toBe('high')
  })

  it('expands single-option thinking_effort and enriches combo model labels', () => {
    const provider = makeProvider()
    const enriched = enrichGooseConfigOptions(
      makeRawConfigOptions('local-smart', ['off']),
      provider,
      'high'
    )
    const modelOpt = enriched.find((o) => o.id === 'model')
    const effortOpt = enriched.find((o) => o.id === 'thinking_effort')

    expect(modelOpt?.type === 'select' && modelOpt.options[0]).toEqual({
      value: 'local-smart',
      name: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B)',
      description: 'Local Mac Studio stack'
    })
    expect(effortOpt?.type === 'select' && effortOpt.currentValue).toBe('high')
    expect(
      effortOpt?.type === 'select' && effortOpt.options.map((o) => ('value' in o ? o.value : ''))
    ).toEqual(['off', 'low', 'medium', 'high'])
  })

  it('leaves native multi-option thinking_effort and non-reasoning models untouched', () => {
    const provider = makeProvider()
    const nativeOptions = enrichGooseConfigOptions(
      makeRawConfigOptions('local-smart', ['off', 'low', 'high']),
      provider,
      'high'
    )
    const nativeEffort = nativeOptions.find((o) => o.id === 'thinking_effort')
    expect(nativeEffort?.type === 'select' && nativeEffort.options).toHaveLength(3)

    const nonReasoning = enrichGooseConfigOptions(
      makeRawConfigOptions('plain-model', ['off']),
      provider,
      'high'
    )
    const nonReasoningEffort = nonReasoning.find((o) => o.id === 'thinking_effort')
    expect(nonReasoningEffort?.type === 'select' && nonReasoningEffort.options).toHaveLength(1)
  })
})

describe('goose effort proxy server', () => {
  const cleanups: (() => Promise<void>)[] = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.()
    }
  })

  it('injects reasoning_effort into JSON payloads for configured reasoning models', async () => {
    const received: Record<string, unknown>[] = []
    const upstream = createServer(async (req: IncomingMessage, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
      }
      received.push(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>)
      res.statusCode = 200
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ ok: true }))
    })
    await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve))
    cleanups.push(() => new Promise((resolve) => upstream.close(() => resolve())))
    const port = (upstream.address() as AddressInfo).port

    const proxy = await startGooseEffortProxyServer({
      upstreamUrl: `http://127.0.0.1:${port}/v1/chat/completions`,
      reasoningModels: new Set(['local-smart'])
    })
    cleanups.push(proxy.close)

    proxy.setEffort('off')
    await fetch(proxy.baseUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'local-smart', messages: [] })
    })

    proxy.setEffort('high')
    await fetch(proxy.baseUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'local-smart', messages: [] })
    })

    expect(received[0]?.reasoning_effort).toBe('none')
    expect(received[1]?.reasoning_effort).toBe('high')
  })

  it('does not overwrite an existing reasoning_effort or touch non-reasoning models', () => {
    const alreadySet = Buffer.from(
      JSON.stringify({ model: 'local-smart', reasoning_effort: 'low' })
    )
    expect(
      JSON.parse(
        injectReasoningEffortIntoPayload(alreadySet, new Set(['local-smart']), 'high').toString(
          'utf8'
        )
      )
    ).toEqual({ model: 'local-smart', reasoning_effort: 'low' })

    const otherModel = Buffer.from(JSON.stringify({ model: 'plain-model' }))
    expect(
      JSON.parse(
        injectReasoningEffortIntoPayload(otherModel, new Set(['local-smart']), 'high').toString(
          'utf8'
        )
      )
    ).toEqual({ model: 'plain-model' })
  })

  it('intercepts thinking_effort setConfigOption and forwards model switches', async () => {
    const provider = makeProvider()
    let proxyEffort: 'off' | 'low' | 'medium' | 'high' | undefined
    const rawSetConfigOption = vi.fn(async (_id: string, value: string) => ({
      configOptions: makeRawConfigOptions(value, ['off'])
    }))
    const fakeConnection = {
      start: vi.fn(async (_options: unknown) => ({
        kind: 'new' as const,
        sessionId: 's1',
        response: {
          sessionId: 's1',
          configOptions: makeRawConfigOptions('local-smart', ['off'])
        }
      })),
      setConfigOption: rawSetConfigOption
    }
    const wrapped = wrapGooseAcpConnection(fakeConnection, provider, {
      setEffort: (e) => {
        proxyEffort = e
      },
      getEffort: () => proxyEffort
    })

    const started = await wrapped.start({ cwd: '/tmp', mcpServers: [] })
    const startEffort = started.response.configOptions?.find((o) => o.id === 'thinking_effort')
    expect(startEffort?.type === 'select' && startEffort.options).toHaveLength(4)

    const updated = await wrapped.setConfigOption('thinking_effort', 'high')
    expect(rawSetConfigOption).not.toHaveBeenCalled()
    expect(proxyEffort).toBe('high')
    const updatedEffort = updated.configOptions?.find((o) => o.id === 'thinking_effort')
    expect(updatedEffort?.type === 'select' && updatedEffort.currentValue).toBe('high')

    await wrapped.setConfigOption('model', 'plain-model')
    expect(rawSetConfigOption).toHaveBeenCalledWith(
      'model',
      'plain-model',
      undefined,
      undefined,
      undefined
    )
  })
})
