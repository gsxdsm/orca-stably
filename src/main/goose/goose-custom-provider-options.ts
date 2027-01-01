import type {
  SessionConfigOption,
  SessionConfigSelectOption
} from '../acp/generated/acp-protocol.generated'
import type { AcpSessionEvent } from '../acp/protocol/acp-session-events'
import type { AcpStructuredConnection } from '../acp/process/acp-structured-connection'
import {
  normalizeGooseProxyEffort,
  type GooseCustomProviderConfig,
  type GooseProxyEffort
} from './goose-custom-provider-config'
import {
  createGooseModelLabelResolver,
  enrichGooseAvailableModels,
  hasGooseModelLabelSources,
  mergeGooseModelLabelSources,
  type GooseModelLabelSources
} from './goose-model-labels'

export { enrichGooseAvailableModels }

export const GOOSE_PROXY_EFFORT_CHOICES: readonly SessionConfigSelectOption[] = [
  { value: 'off', name: 'Off' },
  { value: 'low', name: 'Low' },
  { value: 'medium', name: 'Medium' },
  { value: 'high', name: 'High' }
]

type SelectConfigOption = Extract<SessionConfigOption, { type: 'select' }>
type SelectOptionEntry = SelectConfigOption['options'][number]

function isSelectOptionGroup(
  entry: SelectOptionEntry
): entry is Extract<SelectOptionEntry, { options: SessionConfigSelectOption[] }> {
  return 'options' in entry && Array.isArray(entry.options)
}

function flatSelectChoices(option: SelectConfigOption): SessionConfigSelectOption[] {
  const result: SessionConfigSelectOption[] = []
  for (const entry of option.options) {
    if (isSelectOptionGroup(entry)) {
      result.push(...entry.options)
    } else {
      result.push(entry)
    }
  }
  return result
}

export function isGooseSingleChoiceThoughtLevel(
  configOptions: readonly SessionConfigOption[]
): SelectConfigOption | null {
  for (const option of configOptions) {
    if (option.category === 'thought_level' && option.type === 'select') {
      return flatSelectChoices(option).length <= 1 ? option : null
    }
  }
  return null
}

function activeGooseProviderFromConfigOptions(
  configOptions: readonly SessionConfigOption[]
): string | undefined {
  const providerOption = configOptions.find(
    (option): option is SelectConfigOption => option.id === 'provider' && option.type === 'select'
  )
  return providerOption?.currentValue
}

function isGooseModelConfigOption(option: SessionConfigOption): option is SelectConfigOption {
  return option.type === 'select' && (option.category === 'model' || option.id === 'model')
}

function activeGooseModelFromConfigOptions(
  configOptions: readonly SessionConfigOption[]
): string | undefined {
  const modelOption = configOptions.find(isGooseModelConfigOption)
  return modelOption?.currentValue
}

export function shouldProxyGooseEffort(
  configOptions: readonly SessionConfigOption[],
  provider: GooseCustomProviderConfig
): boolean {
  const activeProvider = activeGooseProviderFromConfigOptions(configOptions)
  if (activeProvider && activeProvider !== provider.providerName) {
    return false
  }
  if (!isGooseSingleChoiceThoughtLevel(configOptions)) {
    return false
  }
  const activeModel = activeGooseModelFromConfigOptions(configOptions)
  return Boolean(activeModel && provider.modelsByName.get(activeModel)?.reasoning)
}

function enrichModelChoice(
  choice: SessionConfigSelectOption,
  resolveLabel: ReturnType<typeof createGooseModelLabelResolver>
): SessionConfigSelectOption {
  const enrichment = resolveLabel(choice.value, choice.name, choice.description ?? undefined)
  if (!enrichment.name && !enrichment.description) {
    return choice
  }
  return {
    ...choice,
    ...(enrichment.name ? { name: enrichment.name } : {}),
    ...(enrichment.description ? { description: enrichment.description } : {})
  }
}

function enrichSelectOptions(
  options: SelectConfigOption['options'],
  resolveLabel: ReturnType<typeof createGooseModelLabelResolver>
): SelectConfigOption['options'] {
  if (options.length === 0) {
    return options
  }
  const first = options[0]
  if (first && isSelectOptionGroup(first)) {
    return (options as Extract<SelectOptionEntry, { options: SessionConfigSelectOption[] }>[]).map(
      (group) => ({
        ...group,
        options: group.options.map((choice) => enrichModelChoice(choice, resolveLabel))
      })
    )
  }
  return (options as SessionConfigSelectOption[]).map((choice) =>
    enrichModelChoice(choice, resolveLabel)
  )
}

export function enrichGooseConfigOptions(
  configOptions: readonly SessionConfigOption[],
  provider: GooseCustomProviderConfig | null,
  proxyEffort: GooseProxyEffort | undefined,
  labelSources?: GooseModelLabelSources
): SessionConfigOption[] {
  const activeProvider = activeGooseProviderFromConfigOptions(configOptions)
  const providerMatches = Boolean(
    provider && (!activeProvider || activeProvider === provider.providerName)
  )
  const merged = mergeGooseModelLabelSources(
    providerMatches ? provider?.modelsByName : undefined,
    labelSources
  )
  const resolveLabel = hasGooseModelLabelSources(merged)
    ? createGooseModelLabelResolver(merged)
    : null
  const expandThoughtLevel =
    provider !== null && providerMatches && shouldProxyGooseEffort(configOptions, provider)
  return configOptions.map((option) => {
    if (isGooseModelConfigOption(option) && resolveLabel) {
      return { ...option, options: enrichSelectOptions(option.options, resolveLabel) }
    }
    if (
      option.category === 'thought_level' &&
      option.type === 'select' &&
      expandThoughtLevel &&
      provider
    ) {
      return {
        ...option,
        currentValue: proxyEffort ?? provider.defaultEffort ?? 'off',
        options: GOOSE_PROXY_EFFORT_CHOICES.map((choice) => ({ ...choice }))
      }
    }
    return option
  })
}

export type GooseWrappableConnection = Pick<AcpStructuredConnection, 'start' | 'setConfigOption'> &
  Partial<Pick<AcpStructuredConnection, 'subscribe'>>

export type GooseEffortState = {
  readonly setEffort: (effort: GooseProxyEffort | undefined) => void
  readonly getEffort: () => GooseProxyEffort | undefined
}

export function wrapGooseAcpConnection<C extends GooseWrappableConnection>(
  connection: C,
  provider: GooseCustomProviderConfig | null,
  proxy?: GooseEffortState,
  labelSources?: GooseModelLabelSources
): C {
  let lastRawConfigOptions: readonly SessionConfigOption[] = []

  const enrich = (
    options: readonly SessionConfigOption[] | null | undefined
  ): SessionConfigOption[] | null | undefined => {
    if (!options) {
      return options
    }
    lastRawConfigOptions = options
    return enrichGooseConfigOptions(options, provider, proxy?.getEffort(), labelSources)
  }

  return new Proxy(connection, {
    get(target, prop) {
      if (prop === 'start') {
        return async (
          options: Parameters<AcpStructuredConnection['start']>[0],
          received?: Parameters<AcpStructuredConnection['start']>[1]
        ) => {
          const enrichStarted = <T extends Awaited<ReturnType<AcpStructuredConnection['start']>>>(
            started: T
          ): T => {
            const configOptions = enrich(started.response.configOptions)
            const models = enrichGooseAvailableModels(
              started.response.models,
              provider,
              labelSources
            )
            if (!configOptions && models === started.response.models) {
              return started
            }
            return {
              ...started,
              response: {
                ...started.response,
                ...(configOptions ? { configOptions } : {}),
                ...(models !== started.response.models ? { models } : {})
              }
            } as T
          }
          const started = await target.start(
            options,
            received ? (accepted) => received(enrichStarted(accepted)) : undefined
          )
          return enrichStarted(started)
        }
      }
      if (prop === 'setConfigOption') {
        return async (
          configId: Parameters<AcpStructuredConnection['setConfigOption']>[0],
          value: Parameters<AcpStructuredConnection['setConfigOption']>[1],
          type?: Parameters<AcpStructuredConnection['setConfigOption']>[2],
          sessionId?: Parameters<AcpStructuredConnection['setConfigOption']>[3],
          timeoutMs?: Parameters<AcpStructuredConnection['setConfigOption']>[4]
        ) => {
          const singleThought = isGooseSingleChoiceThoughtLevel(lastRawConfigOptions)
          if (
            provider &&
            singleThought &&
            configId === singleThought.id &&
            typeof value === 'string' &&
            shouldProxyGooseEffort(lastRawConfigOptions, provider)
          ) {
            const normalized = normalizeGooseProxyEffort(value)
            if (normalized) {
              proxy?.setEffort(normalized)
              return {
                configOptions: enrichGooseConfigOptions(
                  lastRawConfigOptions,
                  provider,
                  normalized,
                  labelSources
                )
              }
            }
          }
          const result = await target.setConfigOption(configId, value, type, sessionId, timeoutMs)
          const configOptions = enrich(result.configOptions)
          return configOptions ? { ...result, configOptions } : result
        }
      }
      if (prop === 'subscribe' && typeof target.subscribe === 'function') {
        const subscribe = target.subscribe.bind(target)
        return (listener: (event: AcpSessionEvent) => void) =>
          subscribe((event) => {
            if (
              event.kind === 'known' &&
              event.notification.update.sessionUpdate === 'config_option_update'
            ) {
              const configOptions = enrich(event.notification.update.configOptions)
              if (configOptions) {
                listener({
                  ...event,
                  notification: {
                    ...event.notification,
                    update: { ...event.notification.update, configOptions }
                  }
                })
                return
              }
            }
            listener(event)
          })
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === 'function' ? value.bind(target) : value
    }
  })
}
