import { homedir } from 'node:os'
import type { ModelInfo, SessionModelState } from '../acp/generated/acp-protocol.generated'
import type { AgentSessionModelOption } from '../../shared/agent-session/options/model-catalog/agent-session-model-option'
import {
  loadGooseCustomProviderModelLabels,
  type GooseCustomModelLabel,
  type GooseCustomProviderConfig
} from './goose-custom-provider-config'

export type GooseModelRouteLabel = {
  readonly model: string
  readonly label?: string
  readonly served?: string
}

export type GooseModelLabelSources = {
  readonly routeLabels?: readonly GooseModelRouteLabel[]
  readonly customProviderModels?: ReadonlyMap<string, GooseCustomModelLabel>
}

export type GooseModelEnrichment = {
  readonly name?: string
  readonly description?: string
}

export function mergeGooseModelLabelSources(
  providerModels: ReadonlyMap<string, GooseCustomModelLabel> | undefined,
  labelSources?: GooseModelLabelSources
): GooseModelLabelSources {
  const customProviderModels = new Map<string, GooseCustomModelLabel>()
  for (const [name, meta] of providerModels ?? []) {
    if (meta.displayName || meta.description) {
      customProviderModels.set(name, {
        ...(meta.displayName ? { displayName: meta.displayName } : {}),
        ...(meta.description ? { description: meta.description } : {})
      })
    }
  }
  for (const [name, meta] of labelSources?.customProviderModels ?? []) {
    if (!customProviderModels.has(name)) {
      customProviderModels.set(name, meta)
    }
  }
  return {
    routeLabels: labelSources?.routeLabels,
    customProviderModels
  }
}

export function hasGooseModelLabelSources(sources: GooseModelLabelSources): boolean {
  return (sources.routeLabels?.length ?? 0) > 0 || (sources.customProviderModels?.size ?? 0) > 0
}

function nonEmptyText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }
  const trimmed = value.trim()
  return trimmed || undefined
}

function stripLeadingProviderPrefix(modelId: string): string | undefined {
  const slashIndex = modelId.indexOf('/')
  const colonIndex = modelId.indexOf(':')
  const separatorIndex =
    slashIndex === -1
      ? colonIndex
      : colonIndex === -1
        ? slashIndex
        : Math.min(slashIndex, colonIndex)
  if (separatorIndex <= 0 || separatorIndex >= modelId.length - 1) {
    return undefined
  }
  return modelId.slice(separatorIndex + 1)
}

function isRawModelName(name: string | undefined, modelId: string, unprefixed?: string): boolean {
  const trimmed = nonEmptyText(name)
  if (!trimmed) {
    return true
  }
  return trimmed === modelId || (unprefixed !== undefined && trimmed === unprefixed)
}

function isRicherLabel(label: string | undefined, modelId: string, unprefixed?: string): boolean {
  const trimmed = nonEmptyText(label)
  if (!trimmed) {
    return false
  }
  return trimmed !== modelId && (unprefixed === undefined || trimmed !== unprefixed)
}

/** Extracts configured `agentModelRoutes.goose` entries without coupling to fork-only settings types. */
export function extractGooseModelRouteLabels(settings: unknown): GooseModelRouteLabel[] {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return []
  }
  const routes = (settings as { agentModelRoutes?: unknown }).agentModelRoutes
  if (!routes || typeof routes !== 'object' || Array.isArray(routes)) {
    return []
  }
  const gooseRoutes = (routes as { goose?: unknown }).goose
  if (!Array.isArray(gooseRoutes)) {
    return []
  }
  const result: GooseModelRouteLabel[] = []
  for (const item of gooseRoutes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue
    }
    const entry = item as Record<string, unknown>
    const model = nonEmptyText(entry.model)
    if (!model) {
      continue
    }
    const label = nonEmptyText(entry.label)
    const served = nonEmptyText(entry.served)
    result.push({
      model,
      ...(label ? { label } : {}),
      ...(served ? { served } : {})
    })
  }
  return result
}

export function createGooseModelLabelResolver(sources: GooseModelLabelSources) {
  const exactRoutes = new Map<string, GooseModelRouteLabel>()
  const fallbackRoutes = new Map<string, GooseModelRouteLabel>()
  for (const route of sources.routeLabels ?? []) {
    const model = nonEmptyText(route.model)
    if (!model) {
      continue
    }
    if (!exactRoutes.has(model)) {
      exactRoutes.set(model, route)
    }
    const served = nonEmptyText(route.served)
    if (served && !exactRoutes.has(served)) {
      exactRoutes.set(served, route)
    }
    const unprefixed = stripLeadingProviderPrefix(model)
    if (unprefixed && !fallbackRoutes.has(unprefixed)) {
      fallbackRoutes.set(unprefixed, route)
    }
  }

  const exactCustom = new Map<string, GooseCustomModelLabel>()
  const fallbackCustom = new Map<string, GooseCustomModelLabel>()
  for (const [key, meta] of sources.customProviderModels ?? []) {
    const normalized = nonEmptyText(key)
    if (!normalized) {
      continue
    }
    if (!exactCustom.has(normalized)) {
      exactCustom.set(normalized, meta)
    }
    const unprefixed = stripLeadingProviderPrefix(normalized)
    if (unprefixed && !fallbackCustom.has(unprefixed)) {
      fallbackCustom.set(unprefixed, meta)
    }
  }

  const findRoute = (
    modelId: string,
    unprefixed: string | undefined
  ): GooseModelRouteLabel | undefined =>
    exactRoutes.get(modelId) ??
    (unprefixed ? exactRoutes.get(unprefixed) : undefined) ??
    fallbackRoutes.get(modelId) ??
    (unprefixed ? fallbackRoutes.get(unprefixed) : undefined)

  const findCustom = (
    modelId: string,
    unprefixed: string | undefined
  ): GooseCustomModelLabel | undefined =>
    exactCustom.get(modelId) ??
    (unprefixed ? exactCustom.get(unprefixed) : undefined) ??
    fallbackCustom.get(modelId) ??
    (unprefixed ? fallbackCustom.get(unprefixed) : undefined)

  return (
    modelId: string,
    currentName?: string,
    currentDescription?: string
  ): GooseModelEnrichment => {
    const trimmedId = nonEmptyText(modelId)
    if (!trimmedId) {
      return {}
    }
    const unprefixed = stripLeadingProviderPrefix(trimmedId)
    const route = findRoute(trimmedId, unprefixed)
    const custom = findCustom(trimmedId, unprefixed)
    const description = !nonEmptyText(currentDescription)
      ? nonEmptyText(custom?.description)
      : undefined

    if (route && isRicherLabel(route.label, trimmedId, unprefixed)) {
      return {
        name: route.label,
        ...(description ? { description } : {})
      }
    }

    if (
      custom &&
      isRawModelName(currentName, trimmedId, unprefixed) &&
      isRicherLabel(custom.displayName, trimmedId, unprefixed)
    ) {
      return {
        name: custom.displayName,
        ...(description ? { description } : {})
      }
    }

    return description ? { description } : {}
  }
}

export function enrichGooseAvailableModels(
  models: SessionModelState | null | undefined,
  provider: GooseCustomProviderConfig | null,
  labelSources?: GooseModelLabelSources
): SessionModelState | null | undefined {
  if (!models || models.availableModels.length === 0) {
    return models
  }
  const merged = mergeGooseModelLabelSources(provider?.modelsByName, labelSources)
  if (!hasGooseModelLabelSources(merged)) {
    return models
  }
  const resolveLabel = createGooseModelLabelResolver(merged)
  let changed = false
  const availableModels: ModelInfo[] = models.availableModels.map((model) => {
    const enrichment = resolveLabel(model.modelId, model.name, model.description ?? undefined)
    if (!enrichment.name && !enrichment.description) {
      return model
    }
    changed = true
    return {
      ...model,
      ...(enrichment.name ? { name: enrichment.name } : {}),
      ...(enrichment.description ? { description: enrichment.description } : {})
    }
  })
  return changed ? { ...models, availableModels } : models
}

export function enrichGooseAgentModelOptions(
  models: readonly AgentSessionModelOption[],
  sources: GooseModelLabelSources
): AgentSessionModelOption[] {
  if (
    models.length === 0 ||
    ((sources.routeLabels?.length ?? 0) === 0 && (sources.customProviderModels?.size ?? 0) === 0)
  ) {
    return [...models]
  }
  const resolve = createGooseModelLabelResolver(sources)
  return models.map((model) => {
    const enrichment = resolve(model.id, model.label, model.description)
    if (!enrichment.name && !enrichment.description) {
      return model
    }
    return {
      ...model,
      ...(enrichment.name ? { label: enrichment.name } : {}),
      ...(enrichment.description ? { description: enrichment.description } : {})
    }
  })
}

export async function enrichGooseModelOptionsForHost(
  models: readonly AgentSessionModelOption[],
  settings: unknown,
  options?: { env?: NodeJS.ProcessEnv; homePath?: string }
): Promise<AgentSessionModelOption[]> {
  if (models.length === 0) {
    return [...models]
  }
  const routeLabels = extractGooseModelRouteLabels(settings)
  const customProviderModels = await loadGooseCustomProviderModelLabels(
    options?.env ?? process.env,
    options?.homePath ?? homedir()
  )
  return enrichGooseAgentModelOptions(models, { routeLabels, customProviderModels })
}
