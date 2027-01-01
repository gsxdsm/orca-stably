import { useCallback, useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import type {
  BotUsageMetricsRange,
  BotUsageMetricsResponse
} from '../../../../src/shared/bots/bot-usage-metrics'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import {
  mergeHostBotUsageMetrics,
  type HostUsageMetricsInput,
  type MergedBotUsageMetrics
} from './bot-usage-metrics-merge'

type HostClientEntry = {
  hostKey: string
  client: RpcClient
}

type FetchResult =
  | { kind: 'ok'; hostKey: string; response: BotUsageMetricsResponse }
  | { kind: 'unsupported'; hostKey: string }
  | { kind: 'error'; hostKey: string }

function isUnsupportedRpcError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return /unknown method|not allowed|not available|not permitted|method not found|unsupported|unrecognized|forbidden/i.test(
    msg
  )
}

/**
 * Queries `bots.metrics.usage` on every connected execution host (both directly paired
 * desktops and one-hop relayed servers like `orca-ha`) and merges into one fleet view.
 */
export function useMobileBotUsageMetrics(options: {
  targets: readonly MobileBotTarget[]
  range: BotUsageMetricsRange
  hostKey: string | null
  now: number
  active?: boolean
}): {
  merged: MergedBotUsageMetrics
  loading: boolean
  unsupportedCount: number
  failedCount: number
  refresh: () => void
} {
  const { targets, range, hostKey, now, active = true } = options
  const [refreshTick, setRefreshTick] = useState(0)

  const uniqueHosts = useMemo<HostClientEntry[]>(() => {
    const map = new Map<string, RpcClient>()
    for (const target of targets) {
      if (hostKey && target.hostKey !== hostKey) {
        continue
      }
      if (target.client && !map.has(target.hostKey)) {
        map.set(target.hostKey, target.client)
      }
    }
    return [...map.entries()].map(([key, client]) => ({ hostKey: key, client }))
  }, [targets, hostKey])

  const queries = useMemo(
    () =>
      uniqueHosts.map(({ hostKey: key, client }) => ({
        queryKey: ['bots.metrics.usage', key, range, refreshTick] as const,
        enabled: active,
        staleTime: 30_000,
        retry: false,
        queryFn: async (): Promise<FetchResult> => {
          try {
            const reply = await client.sendRequest('bots.metrics.usage', { range })
            if (!reply.ok) {
              return isUnsupportedRpcError(reply.error?.message)
                ? { kind: 'unsupported', hostKey: key }
                : { kind: 'error', hostKey: key }
            }
            const response = reply.result as BotUsageMetricsResponse | undefined
            if (!response || typeof response !== 'object' || !response.summary) {
              return { kind: 'error', hostKey: key }
            }
            return { kind: 'ok', hostKey: key, response }
          } catch (error) {
            return isUnsupportedRpcError(error)
              ? { kind: 'unsupported', hostKey: key }
              : { kind: 'error', hostKey: key }
          }
        }
      })),
    [uniqueHosts, range, refreshTick, active]
  )

  const results = useQueries({ queries })

  const { hosts, loading, unsupportedCount, failedCount } = useMemo(() => {
    const okHosts: HostUsageMetricsInput[] = []
    let pending = 0
    let unsupported = 0
    let failed = 0
    for (const result of results) {
      if (result.isPending && result.fetchStatus !== 'idle') {
        pending += 1
        continue
      }
      const data = result.data
      if (!data) {
        continue
      }
      if (data.kind === 'ok') {
        okHosts.push({ hostKey: data.hostKey, response: data.response })
      } else if (data.kind === 'unsupported') {
        unsupported += 1
      } else {
        failed += 1
      }
    }
    return {
      hosts: okHosts,
      loading: uniqueHosts.length > 0 && okHosts.length === 0 && pending > 0,
      unsupportedCount: unsupported,
      failedCount: failed
    }
  }, [results, uniqueHosts.length])

  const merged = useMemo(
    () =>
      mergeHostBotUsageMetrics({
        hosts,
        targets,
        range,
        hostKey,
        now
      }),
    [hosts, targets, range, hostKey, now]
  )

  const refresh = useCallback(() => {
    setRefreshTick((n) => n + 1)
  }, [])

  return { merged, loading, unsupportedCount, failedCount, refresh }
}
