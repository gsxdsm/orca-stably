import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  SessionConfigOption,
  SessionModelState
} from '../acp/generated/acp-protocol.generated'
import {
  gooseConfigDir,
  loadGooseCustomProviderModelLabels,
  type GooseCustomProviderConfig
} from './goose-custom-provider-config'
import {
  enrichGooseAvailableModels,
  enrichGooseConfigOptions,
  wrapGooseAcpConnection
} from './goose-custom-provider-options'
import { prepareGooseCustomProviderConnection } from './goose-custom-provider-effort-proxy'
import { enrichGooseModelOptionsForHost, extractGooseModelRouteLabels } from './goose-model-labels'

function makeCustomProvider(): GooseCustomProviderConfig {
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
          displayName: 'Local Smart (Custom Provider Fallback)',
          description: 'Local Mac Studio 3-model chain',
          reasoning: true
        }
      ],
      [
        'local-fast',
        {
          name: 'local-fast',
          displayName: 'Local Fast (Muse Glimmer 1.5 -> Qwen4 35B)',
          description: 'Fast local chain',
          reasoning: true
        }
      ],
      [
        'omlx/Muse-Glimmer-1.5-30B-oQ4e',
        {
          name: 'omlx/Muse-Glimmer-1.5-30B-oQ4e',
          displayName: 'Muse Glimmer 1.5 30B OQ4e',
          reasoning: true
        }
      ]
    ])
  }
}

describe('goose model label enrichment', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    while (tempDirs.length > 0) {
      await rm(tempDirs.pop()!, { recursive: true, force: true })
    }
  })

  it('prefers agentModelRoutes.goose labels over custom_providers display_name for configOptions and availableModels', () => {
    const provider = makeCustomProvider()
    const routeLabels = extractGooseModelRouteLabels({
      agentModelRoutes: {
        goose: [
          {
            model: 'local-smart',
            label: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B) · OmniRoute'
          },
          {
            model: 'omniroute/frontier',
            served: 'frontier',
            label: 'Frontier (Opus 5.5 + Codex Astra) · OmniRoute'
          }
        ]
      }
    })

    const rawConfigOptions: SessionConfigOption[] = [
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
        currentValue: 'local-smart',
        options: [
          { value: 'local-smart', name: 'local-smart' },
          { value: 'custom_omniroute/local-fast', name: 'custom_omniroute/local-fast' },
          { value: 'frontier', name: 'frontier' },
          { value: 'omlx/Muse-Glimmer-1.5-30B-oQ4e', name: 'omlx/Muse-Glimmer-1.5-30B-oQ4e' },
          { value: 'already-named', name: 'Custom Human Name' },
          { value: 'unmatched-model', name: 'unmatched-model' }
        ]
      }
    ]

    const enrichedConfig = enrichGooseConfigOptions(rawConfigOptions, provider, undefined, {
      routeLabels
    })
    const modelOpt = enrichedConfig.find((option) => option.id === 'model')
    expect(modelOpt?.type === 'select' && modelOpt.options).toEqual([
      {
        value: 'local-smart',
        name: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B) · OmniRoute',
        description: 'Local Mac Studio 3-model chain'
      },
      {
        value: 'custom_omniroute/local-fast',
        name: 'Local Fast (Muse Glimmer 1.5 -> Qwen4 35B)',
        description: 'Fast local chain'
      },
      {
        value: 'frontier',
        name: 'Frontier (Opus 5.5 + Codex Astra) · OmniRoute'
      },
      {
        value: 'omlx/Muse-Glimmer-1.5-30B-oQ4e',
        name: 'Muse Glimmer 1.5 30B OQ4e'
      },
      {
        value: 'already-named',
        name: 'Custom Human Name'
      },
      {
        value: 'unmatched-model',
        name: 'unmatched-model'
      }
    ])

    const rawModels: SessionModelState = {
      currentModelId: 'local-smart',
      availableModels: [
        { modelId: 'local-smart', name: 'local-smart' },
        { modelId: 'local-fast', name: 'local-fast' },
        { modelId: 'frontier', name: 'frontier' },
        { modelId: 'local-fast', name: 'Already Custom Label' }
      ]
    }
    const enrichedModels = enrichGooseAvailableModels(rawModels, provider, { routeLabels })
    expect(enrichedModels?.availableModels).toEqual([
      {
        modelId: 'local-smart',
        name: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B) · OmniRoute',
        description: 'Local Mac Studio 3-model chain'
      },
      {
        modelId: 'local-fast',
        name: 'Local Fast (Muse Glimmer 1.5 -> Qwen4 35B)',
        description: 'Fast local chain'
      },
      {
        modelId: 'frontier',
        name: 'Frontier (Opus 5.5 + Codex Astra) · OmniRoute'
      },
      {
        modelId: 'local-fast',
        name: 'Already Custom Label',
        description: 'Fast local chain'
      }
    ])
  })

  it('wraps ACP start responses to enrich availableModels even when no custom provider config exists', async () => {
    const routeLabels = extractGooseModelRouteLabels({
      agentModelRoutes: {
        goose: [
          {
            model: 'local-smart',
            label: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B)'
          }
        ]
      }
    })
    const fakeConnection = {
      start: vi.fn(
        async (
          _options: unknown,
          received?: (started: {
            kind: 'new'
            sessionId: string
            response: { sessionId: string; models: SessionModelState }
          }) => void
        ) => {
          const started = {
            kind: 'new' as const,
            sessionId: 's-1',
            response: {
              sessionId: 's-1',
              models: {
                currentModelId: 'local-smart',
                availableModels: [
                  { modelId: 'local-smart', name: 'local-smart' },
                  { modelId: 'other-model', name: 'Other Model' }
                ]
              }
            }
          }
          received?.(started)
          return started
        }
      ),
      setConfigOption: vi.fn(async () => ({ configOptions: [] }))
    }

    const wrapped = wrapGooseAcpConnection(fakeConnection, null, undefined, { routeLabels })
    const receivedModels: SessionModelState[] = []
    const started = await wrapped.start({ cwd: '/tmp', mcpServers: [] }, (accepted) => {
      if (accepted.response.models) {
        receivedModels.push(accepted.response.models)
      }
    })

    expect(receivedModels[0]?.availableModels).toEqual([
      {
        modelId: 'local-smart',
        name: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B)'
      },
      { modelId: 'other-model', name: 'Other Model' }
    ])
    expect(started.response.models?.availableModels).toEqual(receivedModels[0]?.availableModels)
  })

  it('respects GOOSE_CONFIG_DIR and XDG_CONFIG_HOME and ignores malformed custom provider JSON safely', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-goose-labels-'))
    tempDirs.push(root)

    const explicitConfig = join(root, 'explicit-goose')
    const explicitProviders = join(explicitConfig, 'custom_providers')
    await mkdir(explicitProviders, { recursive: true })
    await writeFile(join(explicitProviders, 'broken.json'), '{not valid json', 'utf8')
    await writeFile(
      join(explicitProviders, 'custom_omniroute.json'),
      JSON.stringify({
        name: 'custom_omniroute',
        models: [
          {
            name: 'local-fast',
            display_name: 'Local Fast (Muse Glimmer 1.5 -> Qwen4 35B)',
            description: 'Fast local chain'
          },
          {
            name: 'local-smart',
            display_name: 'Local Smart (From Custom Provider)'
          }
        ]
      }),
      'utf8'
    )

    expect(gooseConfigDir({ GOOSE_CONFIG_DIR: explicitConfig }, root)).toBe(explicitConfig)
    expect(gooseConfigDir({ XDG_CONFIG_HOME: join(root, 'xdg') }, root)).toBe(
      join(root, 'xdg', 'goose')
    )
    expect(gooseConfigDir({ GOOSE_PATH_ROOT: join(root, 'path-root') }, root)).toBe(
      join(root, 'path-root', 'config')
    )

    const loaded = await loadGooseCustomProviderModelLabels(
      { GOOSE_CONFIG_DIR: explicitConfig },
      root
    )
    expect(loaded.get('local-fast')).toEqual({
      displayName: 'Local Fast (Muse Glimmer 1.5 -> Qwen4 35B)',
      description: 'Fast local chain'
    })

    const enrichedCatalog = await enrichGooseModelOptionsForHost(
      [
        { id: 'local-smart', label: 'local-smart', isDefault: false, efforts: [] },
        { id: 'local-fast', label: 'local-fast', isDefault: false, efforts: [] },
        { id: 'unknown-model', label: 'unknown-model', isDefault: false, efforts: [] }
      ],
      {
        agentModelRoutes: {
          goose: [
            {
              model: 'local-smart',
              label: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B) · OmniRoute'
            }
          ]
        }
      },
      { env: { GOOSE_CONFIG_DIR: explicitConfig }, homePath: root }
    )

    expect(enrichedCatalog).toEqual([
      {
        id: 'local-smart',
        label: 'Local Smart (Muse Glimmer 1.5 -> NemoChonk Nano 95B -> Qwen4 35B) · OmniRoute',
        isDefault: false,
        efforts: []
      },
      {
        id: 'local-fast',
        label: 'Local Fast (Muse Glimmer 1.5 -> Qwen4 35B)',
        description: 'Fast local chain',
        isDefault: false,
        efforts: []
      },
      {
        id: 'unknown-model',
        label: 'unknown-model',
        isDefault: false,
        efforts: []
      }
    ])

    // Missing custom_providers directory does not throw and returns an empty map.
    const empty = await loadGooseCustomProviderModelLabels(
      { GOOSE_CONFIG_DIR: join(root, 'does-not-exist') },
      root
    )
    expect(empty.size).toBe(0)

    // prepareGooseCustomProviderConnection still wraps when custom_providers/*.json has labels
    // even if config.yaml / active_provider is missing.
    const prepared = await prepareGooseCustomProviderConnection({
      env: { GOOSE_CONFIG_DIR: explicitConfig },
      mode: 'listing',
      homePath: root
    })
    expect(prepared).not.toBeNull()
  })
})
