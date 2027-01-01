import { describe, expect, it } from 'vitest'
import type { BotUsageMetricsResponse } from '../../../../src/shared/bots/bot-usage-metrics'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import {
  cacheHitTone,
  formatCompactTokens,
  formatUsdCost,
  mergeHostBotUsageMetrics
} from './bot-usage-metrics-merge'

const NOW = new Date('2026-12-19T12:00:00').getTime()

function makeTarget(id: string, name: string, hostKey: string, hostName: string): MobileBotTarget {
  return {
    key: `${hostKey}\n${id}`,
    hostKey,
    pairedHostId: 'h1',
    executionHost: LOCAL_EXECUTION_HOST_ID,
    hostName,
    bot: {
      id,
      name,
      agent: 'claude',
      folderWorkspaceId: `ws-${id}`,
      paused: false
    } as MobileBotTarget['bot'],
    client: null,
    online: true,
    needsYou: 0
  }
}

describe('mergeHostBotUsageMetrics', () => {
  it('merges multi-machine token totals, recomputes cacheHitRate, and ranks bots & models', () => {
    const botMac = makeTarget('b1', 'Studio Bot', 'h1\nlocal', 'Mac Studio')
    const botHa = makeTarget('b2', 'Orca Coordinator', 'h1\norca-ha', 'orca-ha')

    const macResp: BotUsageMetricsResponse = {
      range: '30d',
      generatedAt: NOW,
      summary: {
        totalTokens: 120_000,
        newInputTokens: 20_000,
        outputTokens: 10_000,
        cacheReadTokens: 80_000,
        cacheWriteTokens: 10_000,
        reasoningTokens: 0,
        cacheHitRate: 0.8,
        cacheShare: 90_000 / 110_000,
        estimatedCostUsd: 0.6,
        hasPartialCost: false,
        sessions: 2,
        turns: 20,
        activeDays: 1
      },
      daily: [
        {
          day: '2026-12-19',
          totalTokens: 120_000,
          newInputTokens: 20_000,
          outputTokens: 10_000,
          cacheReadTokens: 80_000,
          cacheWriteTokens: 10_000,
          cacheHitRate: 0.8,
          estimatedCostUsd: 0.6
        }
      ],
      byBot: [
        {
          botId: 'b1',
          botName: 'Studio Bot',
          agent: 'claude',
          summary: {
            totalTokens: 120_000,
            newInputTokens: 20_000,
            outputTokens: 10_000,
            cacheReadTokens: 80_000,
            cacheWriteTokens: 10_000,
            reasoningTokens: 0,
            cacheHitRate: 0.8,
            cacheShare: 90_000 / 110_000,
            estimatedCostUsd: 0.6,
            hasPartialCost: false,
            sessions: 2,
            turns: 20
          },
          bySource: [],
          byModel: [],
          topSessions: [],
          daily: []
        }
      ],
      byModel: [
        {
          model: 'claude-sonnet-4-6',
          provider: 'claude',
          totalTokens: 120_000,
          newInputTokens: 20_000,
          outputTokens: 10_000,
          cacheReadTokens: 80_000,
          cacheWriteTokens: 10_000,
          reasoningTokens: 0,
          cacheHitRate: 0.8,
          cacheShare: 90_000 / 110_000,
          estimatedCostUsd: 0.6,
          hasPartialCost: false,
          sessions: 2,
          turns: 20
        }
      ],
      providersWithData: ['claude']
    }

    const haResp: BotUsageMetricsResponse = {
      range: '30d',
      generatedAt: NOW,
      summary: {
        totalTokens: 300_000,
        newInputTokens: 80_000,
        outputTokens: 20_000,
        cacheReadTokens: 200_000,
        cacheWriteTokens: 0,
        reasoningTokens: 0,
        cacheHitRate: 200_000 / 280_000,
        cacheShare: 200_000 / 280_000,
        estimatedCostUsd: 1.4,
        hasPartialCost: false,
        sessions: 5,
        turns: 50,
        activeDays: 1
      },
      daily: [
        {
          day: '2026-12-19',
          totalTokens: 300_000,
          newInputTokens: 80_000,
          outputTokens: 20_000,
          cacheReadTokens: 200_000,
          cacheWriteTokens: 0,
          cacheHitRate: 200_000 / 280_000,
          estimatedCostUsd: 1.4
        }
      ],
      byBot: [
        {
          botId: 'b2',
          botName: 'Orca Coordinator',
          agent: 'codex',
          summary: {
            totalTokens: 300_000,
            newInputTokens: 80_000,
            outputTokens: 20_000,
            cacheReadTokens: 200_000,
            cacheWriteTokens: 0,
            reasoningTokens: 0,
            cacheHitRate: 200_000 / 280_000,
            cacheShare: 200_000 / 280_000,
            estimatedCostUsd: 1.4,
            hasPartialCost: false,
            sessions: 5,
            turns: 50
          },
          bySource: [],
          byModel: [],
          topSessions: [],
          daily: []
        }
      ],
      byModel: [
        {
          model: 'gpt-5.3-codex',
          provider: 'codex',
          totalTokens: 300_000,
          newInputTokens: 80_000,
          outputTokens: 20_000,
          cacheReadTokens: 200_000,
          cacheWriteTokens: 0,
          reasoningTokens: 0,
          cacheHitRate: 200_000 / 280_000,
          cacheShare: 200_000 / 280_000,
          estimatedCostUsd: 1.4,
          hasPartialCost: false,
          sessions: 5,
          turns: 50
        }
      ],
      providersWithData: ['codex']
    }

    const merged = mergeHostBotUsageMetrics({
      hosts: [
        { hostKey: 'h1\nlocal', response: macResp },
        { hostKey: 'h1\norca-ha', response: haResp }
      ],
      targets: [botMac, botHa],
      range: '30d',
      now: NOW
    })

    expect(merged.hasAnyData).toBe(true)
    expect(merged.summary.totalTokens).toBe(420_000)
    expect(merged.summary.cacheHitRate).toBeCloseTo(280_000 / 380_000, 6)
    expect(merged.summary.estimatedCostUsd).toBeCloseTo(2, 6)
    expect(merged.byBot.map((b) => b.target.bot.id)).toEqual(['b2', 'b1'])
    expect(merged.byModel.map((m) => m.model)).toEqual(['gpt-5.3-codex', 'claude-sonnet-4-6'])
    expect(merged.daily).toHaveLength(14)
    expect(merged.bestDay?.totalTokens).toBe(420_000)
  })
})

describe('token & cost formatters', () => {
  it('formats tokens, costs, and cache hit tones', () => {
    expect(formatCompactTokens(0)).toBe('0')
    expect(formatCompactTokens(950)).toBe('950')
    expect(formatCompactTokens(12_400)).toBe('12.4K')
    expect(formatCompactTokens(4_820_000)).toBe('4.82M')
    expect(formatCompactTokens(1_250_000_000)).toBe('1.25B')

    expect(formatUsdCost(null)).toBe('—')
    expect(formatUsdCost(0)).toBe('$0.00')
    expect(formatUsdCost(0.0042)).toBe('$0.0042')
    expect(formatUsdCost(12.345)).toBe('$12.35')

    expect(cacheHitTone(0.85)).toBe('good')
    expect(cacheHitTone(0.55)).toBe('warn')
    expect(cacheHitTone(0.2)).toBe('low')
    expect(cacheHitTone(null)).toBe('none')
  })
})
