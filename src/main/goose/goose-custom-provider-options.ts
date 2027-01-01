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

function activeGooseModelFromConfigOptions(
  configOptions: readonly SessionConfigOption[]
): string | undefined {
  const modelOption = configOptions.find(
    (option): option is SelectConfigOption =>
      option.category === 'model' && option.type === 'select'
  )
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
  provider: GooseCustomProviderConfig
): SessionConfigSelectOption {
  const meta = provider.modelsByName.get(choice.value)
  if (!meta) {
    return choice
  }
  return {
    ...choice,
    ...(meta.displayName ? { name: meta.displayName } : {}),
    ...(meta.description ? { description: meta.description } : {})
  }
}

function enrichSelectOptions(
  options: SelectConfigOption['options'],
  provider: GooseCustomProviderConfig
): SelectConfigOption['options'] {
  if (options.length === 0) {
    return options
  }
  const first = options[0]
  if (first && isSelectOptionGroup(first)) {
    return (options as Extract<SelectOptionEntry, { options: SessionConfigSelectOption[] }>[]).map(
      (group) => ({
        ...group,
        options: group.options.map((choice) => enrichModelChoice(choice, provider))
      })
    )
  }
  return (options as SessionConfigSelectOption[]).map((choice) =>
    enrichModelChoice(choice, provider)
  )
}

export function enrichGooseConfigOptions(
  configOptions: readonly SessionConfigOption[],
  provider: GooseCustomProviderConfig,
  proxyEffort: GooseProxyEffort | undefined
): SessionConfigOption[] {
  const activeProvider = activeGooseProviderFromConfigOptions(configOptions)
  if (activeProvider && activeProvider !== provider.providerName) {
    return [...configOptions]
  }
  const expandThoughtLevel = shouldProxyGooseEffort(configOptions, provider)
  return configOptions.map((option) => {
    if (option.category === 'model' && option.type === 'select' && provider.hasModelLabels) {
      return { ...option, options: enrichSelectOptions(option.options, provider) }
    }
    if (option.category === 'thought_level' && option.type === 'select' && expandThoughtLevel) {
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
  provider: GooseCustomProviderConfig,
  proxy?: GooseEffortState
): C {
  let lastRawConfigOptions: readonly SessionConfigOption[] = []

  const enrich = (
    options: readonly SessionConfigOption[] | null | undefined
  ): SessionConfigOption[] | null | undefined => {
    if (!options) {
      return options
    }
    lastRawConfigOptions = options
    return enrichGooseConfigOptions(options, provider, proxy?.getEffort())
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
            return configOptions
              ? ({ ...started, response: { ...started.response, configOptions } } as T)
              : started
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
            singleThought &&
            configId === singleThought.id &&
            typeof value === 'string' &&
            shouldProxyGooseEffort(lastRawConfigOptions, provider)
          ) {
            const normalized = normalizeGooseProxyEffort(value)
            if (normalized) {
              proxy?.setEffort(normalized)
              return {
                configOptions: enrichGooseConfigOptions(lastRawConfigOptions, provider, normalized)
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
