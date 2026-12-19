import { useCallback, useMemo, type ReactNode } from 'react'
import { useQueries, type QueryObserverResult } from '@tanstack/react-query'
import { HOST_LIST_TARGET, NO_HOST_LIST_INPUT } from '../../host-screen/catalog/host-list-queries'
import { hostObserverOptions } from '../../query/host-query'
import { homeStatsQuery } from '../../stats/home-stats-summary-read'
import {
  totalHomeStats,
  type HomeStatsRow,
  type HomeStatsSummary
} from '../../stats/home-stats-total'
import { useAllHostClients } from '../../transport/connection/use-all-host-clients'
import type { MobileBotMachine, MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotTaskRowEntry } from '../tasks/bot-tasks-filter'
import { useAllMobileBotTargets } from '../tasks/use-all-mobile-bot-targets'
import { useMobileBotTasksItems } from '../tasks/use-mobile-bot-tasks-items'
import {
  computeBotMetrics,
  type BotMetricsRange,
  type BotMetricsSnapshot
} from './bot-metrics-model'

export type UseMobileBotMetricsResult = {
  snapshot: BotMetricsSnapshot
  entries: BotTaskRowEntry[]
  targets: MobileBotTarget[]
  machines: MobileBotMachine[]
  connectedHostCount: number
  orcaStats: HomeStatsSummary | null
  loading: boolean
  anyFailed: boolean
  readers: ReactNode
  refresh: () => void
}

/**
 * Multi-machine Bot Metrics hook: aggregates live bots, items, worker chains, PRs,
 * and `stats.summary` across every directly paired host and one-hop relayed server.
 */
export function useMobileBotMetrics(options: {
  range: BotMetricsRange
  hostKey: string | null
  botKey?: string | null
  now: number
  active?: boolean
}): UseMobileBotMetricsResult {
  const { range, hostKey, botKey = null, now, active = true } = options
  const {
    targets,
    machines,
    hosts,
    connectedHosts,
    loading: botsLoading
  } = useAllMobileBotTargets({ enabled: active })

  const {
    entries,
    readers,
    loading: itemsLoading,
    anyFailed,
    retryAll
  } = useMobileBotTasksItems({ targets, active })

  const hostIds = useMemo(() => hosts.map((host) => host.id), [hosts])
  const allClients = useAllHostClients(hostIds, { autoConnectHostIds: hostIds })
  const clientByHostId = useMemo(
    () => new Map(allClients.map((entry) => [entry.hostId, entry])),
    [allClients]
  )

  const statsQueries = useMemo(
    () =>
      hosts.map((host) => {
        const entry = clientByHostId.get(host.id)
        const client = entry?.state === 'connected' ? entry.client : null
        return {
          ...hostObserverOptions(
            homeStatsQuery,
            client,
            host.id,
            HOST_LIST_TARGET,
            NO_HOST_LIST_INPUT
          ),
          enabled: active && client !== null
        }
      }),
    [hosts, clientByHostId, active]
  )

  const combineStats = useCallback(
    (results: QueryObserverResult<HomeStatsRow>[]): Record<string, HomeStatsRow> =>
      Object.fromEntries(hosts.map((host, index) => [host.id, results[index]?.data])),
    [hosts]
  )

  const statsByHost = useQueries({
    queries: statsQueries,
    combine: combineStats
  })

  const orcaStats = useMemo(() => totalHomeStats(statsByHost, hostIds), [statsByHost, hostIds])

  const snapshot = useMemo(
    () =>
      computeBotMetrics({
        targets,
        machines,
        entries,
        range,
        hostKey,
        botKey,
        now
      }),
    [targets, machines, entries, range, hostKey, botKey, now]
  )

  return {
    snapshot,
    entries,
    targets,
    machines,
    connectedHostCount: connectedHosts.length,
    orcaStats,
    loading: botsLoading || itemsLoading,
    anyFailed,
    readers,
    refresh: retryAll
  }
}
