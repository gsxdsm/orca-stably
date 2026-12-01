import * as z from 'zod'
import { ANTIGRAVITY_USAGE_SOURCES } from '../../../src/shared/agent-usage/rate-limits/antigravity-usage-source'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../transport/rpc/rpc-operation-result-reader'

const antigravityUsageSourceSchema = z.enum(ANTIGRAVITY_USAGE_SOURCES)

const hostAntigravityUsageSettingsSchema = z
  .object({
    settings: z
      .object({
        antigravityUsageSource: antigravityUsageSourceSchema.optional(),
        antigravityUsageEnabled: z.boolean().optional()
      })
      .passthrough()
      .optional()
  })
  .passthrough()
  .transform((value) => value.settings ?? null)

/** The opt-in field is absent on older hosts. */
export const antigravityUsageSettingsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'settings.antigravity-usage-source-or-skip',
    method: 'settings.get',
    acceptance: 'success-result-or-skip',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('antigravity-usage-source', hostAntigravityUsageSettingsSchema)
  })
)

export const antigravityUsageSettingsWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'settings.update-antigravity-usage-source',
    method: 'settings.update',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('antigravity-usage-source-written', hostAntigravityUsageSettingsSchema)
  })
)
