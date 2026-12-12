/* eslint-disable max-lines -- Why: the fork's additions sit beside upstream's in this owner after the upstream merge. */
import * as z from 'zod'
import { translate } from '../i18n/mobile-i18n'
import {
  AccountIdSchema,
  ProviderRateLimitsSchema as BaseProviderRateLimitsSchema,
  type RateLimitWindowSchema,
  TimestampSchema
} from './accounts-snapshot-usage-schema'

const ProviderRateLimitsSchema = BaseProviderRateLimitsSchema.extend({
  // What an 'ok' reading needs said beside it, e.g. Muse before its first turn in a window.
  notice: z.string().nullish().catch(undefined)
}).passthrough()

// The slots that carry accounts; their exact identity is checked against the slot below.
const AccountProviderRateLimitsSchema = ProviderRateLimitsSchema.extend({
  provider: z.enum(['claude', 'codex'])
})

export {
  AccountIdSchema,
  AccountProviderRateLimitsSchema,
  ProviderRateLimitsSchema,
  TimestampSchema
}

const InactiveAccountUsageSchema = z
  .object({
    accountId: AccountIdSchema,
    rateLimits: AccountProviderRateLimitsSchema.nullable(),
    updatedAt: TimestampSchema,
    isFetching: z.boolean()
  })
  .passthrough()

const AntigravityAccountUsageSchema = z
  .object({
    accountId: AccountIdSchema,
    email: z.string().nullable(),
    displayName: z.string().optional(),
    active: z.boolean(),
    selected: z.boolean().optional(),
    rateLimits: ProviderRateLimitsSchema.nullable()
  })
  .passthrough()

const RuntimeSelectionSchema = z
  .object({
    host: AccountIdSchema.nullable(),
    wsl: z.record(z.string().min(1), AccountIdSchema.nullable())
  })
  .passthrough()

function checkWslDistro(
  runtime: 'host' | 'wsl',
  wslDistro: string | null | undefined,
  label: string,
  context: z.RefinementCtx
): void {
  const issue = (message: string) =>
    context.addIssue({ code: 'custom', message, path: ['wslDistro'] })
  if (runtime === 'host' && wslDistro != null) {
    issue(`Host ${label} cannot name a WSL distro`)
  }
  if (runtime === 'wsl' && wslDistro != null && wslDistro.trim() !== wslDistro) {
    issue(`WSL ${label} require an exact distro`)
  }
}

export const RateLimitRuntimeTargetSchema = z
  .object({
    runtime: z.enum(['host', 'wsl']),
    wslDistro: z.string().min(1).nullable()
  })
  .passthrough()
  .superRefine((target, context) =>
    checkWslDistro(target.runtime, target.wslDistro, 'rate-limit targets', context)
  )

const HostRateLimitRuntimeTarget = {
  runtime: 'host' as const,
  wslDistro: null
}

const ClaudeAccountSummarySchema = z
  .object({
    id: AccountIdSchema,
    email: z.string().min(1),
    displayName: z.string().optional(),
    managedAuthRuntime: z.enum(['host', 'wsl']).optional(),
    wslDistro: z.string().nullable().optional(),
    authMethod: z.enum(['subscription-oauth', 'unknown']).optional(),
    organizationUuid: z.string().nullable().optional(),
    organizationName: z.string().nullable().optional(),
    createdAt: TimestampSchema.optional(),
    updatedAt: TimestampSchema.optional(),
    lastAuthenticatedAt: TimestampSchema.optional(),
    // Its folder holds no login yet: Accounts offers Sign in.
    needsSignIn: z.literal(true).optional()
  })
  .passthrough()

const CodexAccountSummarySchema = z
  .object({
    id: AccountIdSchema,
    email: z.string().min(1),
    displayName: z.string().optional(),
    managedHomeRuntime: z.enum(['host', 'wsl']).optional(),
    wslDistro: z.string().nullable().optional(),
    providerAccountId: z.string().nullable().optional(),
    workspaceLabel: z.string().nullable().optional(),
    workspaceAccountId: z.string().nullable().optional(),
    createdAt: TimestampSchema.optional(),
    updatedAt: TimestampSchema,
    lastAuthenticatedAt: TimestampSchema.optional()
  })
  .passthrough()
  .superRefine((account, context) =>
    checkWslDistro(
      account.managedHomeRuntime ?? 'host',
      account.wslDistro,
      'Codex accounts',
      context
    )
  )

const ManagedDataAccountSummarySchema = z
  .object({
    id: AccountIdSchema,
    label: z.string().min(1),
    integrations: z.array(z.string()),
    createdAt: TimestampSchema
  })
  .passthrough()

const ManagedDataAccountsStateSchema = z
  .object({
    accounts: z.array(ManagedDataAccountSummarySchema),
    activeAccountId: AccountIdSchema.nullable()
  })
  .passthrough()

const OPTIONAL_RATE_LIMIT_IDENTITIES = [
  ['gemini', 'gemini', 'Gemini'],
  ['opencodeGo', 'opencode-go', 'OpenCode Go'],
  ['antigravity', 'antigravity', 'Antigravity'],
  ['minimax', 'minimax', 'MiniMax'],
  ['grok', 'grok', 'Grok'],
  ['cursor', 'cursor', 'Cursor'],
  ['zcode', 'zcode', 'Zcode']
] as const
function addIssue(context: z.RefinementCtx, message: string, path: (string | number)[]): void {
  context.addIssue({ code: 'custom', message, path })
}

export const AccountsSnapshotSchema = z
  .object({
    // Older hosts omit managed OpenCode and Devin profiles.
    opencode: ManagedDataAccountsStateSchema.optional(),
    devin: ManagedDataAccountsStateSchema.optional(),
    claude: z
      .object({
        accounts: z.array(ClaudeAccountSummarySchema),
        activeAccountId: AccountIdSchema.nullable(),
        activeAccountIdsByRuntime: RuntimeSelectionSchema.optional()
      })
      .passthrough(),
    codex: z
      .object({
        accounts: z.array(CodexAccountSummarySchema),
        activeAccountId: AccountIdSchema.nullable(),
        activeAccountIdsByRuntime: RuntimeSelectionSchema.optional()
      })
      .passthrough(),
    rateLimits: z
      .object({
        claude: AccountProviderRateLimitsSchema.nullable(),
        codex: AccountProviderRateLimitsSchema.nullable(),
        // Older compatible hosts omit runtime target fields and retain host-only selection semantics.
        claudeTarget: RateLimitRuntimeTargetSchema.default(HostRateLimitRuntimeTarget),
        codexTarget: RateLimitRuntimeTargetSchema.default(HostRateLimitRuntimeTarget),
        antigravityTarget: RateLimitRuntimeTargetSchema.default(HostRateLimitRuntimeTarget),
        inactiveClaudeAccounts: z.array(InactiveAccountUsageSchema),
        inactiveCodexAccounts: z.array(InactiveAccountUsageSchema),
        antigravityAccounts: z.array(AntigravityAccountUsageSchema).optional().catch(undefined),
        // Older hosts omit these providers. Each field matches the desktop rate-limit snapshot.
        gemini: ProviderRateLimitsSchema.nullable().optional(),
        opencodeGo: ProviderRateLimitsSchema.nullable().optional(),
        antigravity: ProviderRateLimitsSchema.nullable().optional(),
        minimax: ProviderRateLimitsSchema.nullable().optional(),
        grok: ProviderRateLimitsSchema.nullable().optional(),
        cursor: ProviderRateLimitsSchema.nullable().optional(),
        zcode: ProviderRateLimitsSchema.nullable().optional(),
        minimaxCookieConfigured: z.boolean().optional(),
        minimaxApiKeyConfigured: z.boolean().optional(),
        opencodeGoApiKeyConfigured: z.boolean().optional(),
        grokAuthConfigured: z.boolean().optional(),
        cursorAuthConfigured: z.boolean().optional(),
        zcodePlanApiKeyConfigured: z.boolean().optional()
      })
      .passthrough()
  })
  .passthrough()
  .superRefine((snapshot, context) => {
    for (const [field, provider, label] of [
      ['claude', 'claude', 'Claude'],
      ['codex', 'codex', 'Codex'],
      ...OPTIONAL_RATE_LIMIT_IDENTITIES
    ] as const) {
      const limits = snapshot.rateLimits[field]
      if (limits && limits.provider !== provider) {
        addIssue(context, `${label} limits use the wrong provider identity`, [
          'rateLimits',
          field,
          'provider'
        ])
      }
    }
    for (const [field, provider, label] of [
      ['inactiveClaudeAccounts', 'claude', 'Inactive Claude'],
      ['inactiveCodexAccounts', 'codex', 'Inactive Codex']
    ] as const) {
      for (const [index, entry] of snapshot.rateLimits[field].entries()) {
        if (entry.rateLimits && entry.rateLimits.provider !== provider) {
          addIssue(context, `${label} limits use the wrong provider identity`, [
            'rateLimits',
            field,
            index,
            'rateLimits',
            'provider'
          ])
        }
      }
    }
  })

export type RateLimitWindow = z.infer<typeof RateLimitWindowSchema>
export type ProviderRateLimits = z.infer<typeof ProviderRateLimitsSchema>
export type AccountProviderRateLimits = z.infer<typeof AccountProviderRateLimitsSchema>
export type InactiveAccountUsage = z.infer<typeof InactiveAccountUsageSchema>
export type AntigravityAccountUsage = z.infer<typeof AntigravityAccountUsageSchema>
export type RateLimitRuntimeTarget = z.infer<typeof RateLimitRuntimeTargetSchema>
export type ClaudeAccountSummary = z.infer<typeof ClaudeAccountSummarySchema>
export type CodexAccountSummary = z.infer<typeof CodexAccountSummarySchema>
export type ManagedDataAccountSummary = z.infer<typeof ManagedDataAccountSummarySchema>
export type ManagedDataAccountsState = z.infer<typeof ManagedDataAccountsStateSchema>
export type AccountsSnapshot = z.infer<typeof AccountsSnapshotSchema>

export class AccountsSnapshotError extends Error {
  constructor() {
    super(
      translate(
        'components.accountsSnapshot.invalidSnapshot',
        'Invalid accounts snapshot from host'
      )
    )
    this.name = 'AccountsSnapshotError'
  }
}

export function decodeAccountsSnapshot(value: unknown): AccountsSnapshot {
  const result = AccountsSnapshotSchema.safeParse(value)
  if (!result.success) {
    throw new AccountsSnapshotError()
  }
  return result.data
}
