import { readFile } from 'node:fs/promises'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type {
  BotUsageMetricsRange,
  BotUsageMetricsResponse,
  BotUsageProviderId
} from '../../shared/bots/bot-usage-metrics'
import { worktreesUnderHomes } from './work/bot-handed-workspaces'
import { estimateCostUsd as estimateClaudeCostUsd } from '../claude-usage/claude-model-pricing'
import { estimateCostUsd as estimateCodexCostUsd } from '../codex-usage/codex-usage-cost-estimate'
import { hostUsageCacheFile } from '../usage/host-usage-analytics'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  aggregateBotUsageMetrics,
  type BotAttributionTarget,
  type NormalizedUsageSession
} from './bot-usage-metrics-aggregator'

type RawCacheFile = {
  sessions?: unknown[]
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function collectWorktreeIds(raw: Record<string, unknown>): string[] {
  const ids = new Set<string>()
  const primary = asString(raw.primaryWorktreeId)
  if (primary) {
    ids.add(primary)
  }
  if (Array.isArray(raw.locationBreakdown)) {
    for (const loc of raw.locationBreakdown) {
      if (loc && typeof loc === 'object') {
        const wt = asString((loc as Record<string, unknown>).worktreeId)
        if (wt) {
          ids.add(wt)
        }
      }
    }
  }
  return [...ids]
}

function dayKeyFromIso(iso: string): string {
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) {
    return iso.slice(0, 10)
  }
  const d = new Date(parsed)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function parseProviderSessions(
  provider: BotUsageProviderId,
  rawSessions: readonly unknown[]
): NormalizedUsageSession[] {
  const out: NormalizedUsageSession[] = []
  for (const item of rawSessions) {
    if (!item || typeof item !== 'object') {
      continue
    }
    const raw = item as Record<string, unknown>
    const sessionId = asString(raw.sessionId)
    const lastActiveAt = asString(raw.lastTimestamp) ?? asString(raw.firstTimestamp)
    if (!sessionId || !lastActiveAt) {
      continue
    }
    const lastActiveMs = Date.parse(lastActiveAt)
    if (!Number.isFinite(lastActiveMs)) {
      continue
    }
    const worktreeIds = collectWorktreeIds(raw)

    if (provider === 'claude') {
      const model = asString(raw.model)
      const newInputTokens = asNumber(raw.totalInputTokens)
      const outputTokens = asNumber(raw.totalOutputTokens)
      const cacheReadTokens = asNumber(raw.totalCacheReadTokens)
      const cacheWriteTokens = asNumber(raw.totalCacheWriteTokens)
      const cacheWrite1hTokens = asNumber(raw.totalCacheWrite1hTokens)
      const totalTokens = newInputTokens + outputTokens + cacheReadTokens + cacheWriteTokens
      const estimatedCostUsd = estimateClaudeCostUsd(model, {
        inputTokens: newInputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        cacheWrite1hTokens
      })
      const firstLoc = Array.isArray(raw.locationBreakdown)
        ? (raw.locationBreakdown[0] as Record<string, unknown> | undefined)
        : undefined
      out.push({
        provider,
        sessionId,
        lastActiveAt,
        lastActiveMs,
        dayKey: dayKeyFromIso(lastActiveAt),
        model,
        projectLabel: asString(firstLoc?.projectLabel) ?? asString(raw.lastGitBranch),
        worktreeIds,
        newInputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        reasoningTokens: 0,
        totalTokens,
        estimatedCostUsd,
        turns: asNumber(raw.turnCount)
      })
      continue
    }

    const model = asString(raw.primaryModel) ?? asString(raw.model)
    const totalInput = asNumber(raw.totalInputTokens)
    const cacheReadTokens = asNumber(raw.totalCachedInputTokens)
    const newInputTokens = Math.max(totalInput - cacheReadTokens, 0)
    const outputTokens = asNumber(raw.totalOutputTokens)
    const reasoningTokens = asNumber(raw.totalReasoningOutputTokens)
    const cacheWriteTokens =
      provider === 'codex'
        ? asNumber(raw.cacheWriteTokens ?? raw.cacheWriteInputTokens)
        : asNumber(raw.cacheWriteInputTokens)
    const totalTokens =
      asNumber(raw.totalTokens) ||
      newInputTokens + cacheReadTokens + cacheWriteTokens + outputTokens

    let estimatedCostUsd: number | null = null
    if (provider === 'codex') {
      estimatedCostUsd = estimateCodexCostUsd(model, {
        inputTokens: totalInput,
        cachedInputTokens: cacheReadTokens,
        cacheWriteTokens,
        outputTokens,
        longContextInputTokens: asNumber(raw.longContextInputTokens),
        longContextCachedInputTokens: asNumber(raw.longContextCachedInputTokens),
        longContextCacheWriteTokens: asNumber(raw.longContextCacheWriteTokens),
        longContextOutputTokens: asNumber(raw.longContextOutputTokens)
      })
    } else if (provider === 'opencode' && typeof raw.estimatedCostUsd === 'number') {
      estimatedCostUsd = Number.isFinite(raw.estimatedCostUsd) ? raw.estimatedCostUsd : null
    }

    out.push({
      provider,
      sessionId,
      lastActiveAt,
      lastActiveMs,
      dayKey: dayKeyFromIso(lastActiveAt),
      model,
      projectLabel: asString(raw.primaryProjectLabel),
      worktreeIds,
      newInputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      reasoningTokens,
      totalTokens,
      estimatedCostUsd,
      turns: asNumber(raw.eventCount)
    })
  }
  return out
}

const PROVIDER_CACHE_FILES: readonly { provider: BotUsageProviderId; fileName: string }[] = [
  { provider: 'claude', fileName: 'orca-claude-usage.json' },
  { provider: 'codex', fileName: 'orca-codex-usage.json' },
  { provider: 'opencode', fileName: 'orca-opencode-usage.json' },
  { provider: 'muse', fileName: 'orca-muse-usage.json' }
]

async function readAllHostUsageSessions(): Promise<NormalizedUsageSession[]> {
  const results = await Promise.all(
    PROVIDER_CACHE_FILES.map(async ({ provider, fileName }) => {
      const path = hostUsageCacheFile(fileName)
      if (!path) {
        return []
      }
      try {
        const raw = JSON.parse(await readFile(path, 'utf8')) as RawCacheFile
        return Array.isArray(raw.sessions) ? parseProviderSessions(provider, raw.sessions) : []
      } catch {
        return []
      }
    })
  )
  return results.flat()
}

async function buildBotAttributionTargets(
  runtime: OrcaRuntimeService
): Promise<BotAttributionTarget[]> {
  const bots = runtime.parts.bots.records.list()
  if (bots.length === 0) {
    return []
  }

  const homeKeys = bots.map((bot) => folderWorkspaceKey(bot.folderWorkspaceId))
  const lineage = await runtime.parts.projects.listWorkspaceLineage().catch(() => ({}))
  const worktreesByHome = worktreesUnderHomes(lineage, homeKeys)

  const statusRows = runtime.parts.host.getAgentStatusSnapshotFn?.() ?? []
  const providerSessionByTabId = new Map<string, string>()
  for (const row of statusRows) {
    if (row.tabId && row.providerSession?.id) {
      providerSessionByTabId.set(row.tabId, row.providerSession.id)
    }
  }

  const automations = runtime.parts.commands.automations.listForScope().automations
  const automationsByBotId = new Map<string, typeof automations>()
  for (const auto of automations) {
    const botId = auto.bot?.botId
    if (!botId) {
      continue
    }
    const list = automationsByBotId.get(botId)
    if (list) {
      list.push(auto)
    } else {
      automationsByBotId.set(botId, [auto])
    }
  }

  return await Promise.all(
    bots.map(async (bot): Promise<BotAttributionTarget> => {
      const homeWorkspaceId = folderWorkspaceKey(bot.folderWorkspaceId)
      const chatSessions = new Map<
        string,
        { title: string; source: 'home' | 'chat' | 'automation' }
      >()
      const automationSessions = new Map<string, string>()
      const workerSessions = new Map<string, string>()
      const workerWorktreeIds = new Set<string>(worktreesByHome.get(homeWorkspaceId) ?? [])

      try {
        const tabs = await runtime.parts.chats.listChatSessionTabs(homeWorkspaceId)
        for (const tab of tabs) {
          const isHome = tab.sessionId === bot.chatSessionId
          const title = tab.title?.trim() || (isHome ? 'Home' : 'Side chat')
          const source = isHome ? 'home' : 'chat'
          chatSessions.set(tab.sessionId, { title, source })
          const providerSid = providerSessionByTabId.get(tab.sessionId)
          if (providerSid) {
            chatSessions.set(providerSid, { title, source })
          }
        }
      } catch {
        // Ignore unreadable chat tabs for an offline or freshly-created bot.
      }

      const botAutos = automationsByBotId.get(bot.id) ?? []
      if (botAutos.length > 0) {
        try {
          const runsByAuto = await runtime.parts.commands.automations.listRunsByAutomation(
            botAutos.map((a) => a.id)
          )
          for (const auto of botAutos) {
            const runs = runsByAuto.get(auto.id) ?? []
            for (const run of runs) {
              const providerSid = run.usage?.providerSessionId
              if (providerSid) {
                automationSessions.set(providerSid, auto.name || 'Automation')
              }
              if (run.terminalSessionId) {
                automationSessions.set(run.terminalSessionId, auto.name || 'Automation')
              }
              if (run.workspaceId && run.workspaceId !== homeWorkspaceId) {
                workerWorktreeIds.add(run.workspaceId)
              }
            }
          }
        } catch {
          // Ignore automation run read errors.
        }
      }

      return {
        botId: bot.id,
        botName: bot.name,
        agent: bot.agent,
        homeWorkspaceId,
        chatSessions,
        automationSessions,
        workerSessions,
        workerWorktreeIds
      }
    })
  )
}

export async function readHostBotUsageMetrics(
  runtime: OrcaRuntimeService,
  options: { range?: BotUsageMetricsRange; botId?: string | null }
): Promise<BotUsageMetricsResponse> {
  const [bots, sessions] = await Promise.all([
    buildBotAttributionTargets(runtime),
    readAllHostUsageSessions()
  ])
  return aggregateBotUsageMetrics({
    bots,
    sessions,
    range: options.range ?? '30d',
    botId: options.botId ?? null,
    now: Date.now()
  })
}
