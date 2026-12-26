import { defineMethod } from '../core'
import { BotUsageMetricsParamsSchema } from '../../../../shared/bots/bot-usage-metrics'
import { readHostBotUsageMetrics } from '../../../bots/bot-usage-metrics-host'

export const BOT_METRICS_METHODS = [
  defineMethod({
    name: 'bots.metrics.usage',
    permission: 'workspace',
    share: 'not-shared',
    callers: { phone: 'execution-host', teammate: 'refused' },
    params: BotUsageMetricsParamsSchema,
    handler: async (params, { runtime }) =>
      readHostBotUsageMetrics(runtime, {
        range: params.range,
        botId: params.botId
      })
  })
]
