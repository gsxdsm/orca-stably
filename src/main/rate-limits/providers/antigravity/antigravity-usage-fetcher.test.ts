import { beforeEach, describe, expect, it } from 'vitest'
import type { runProcess } from '@orca/process-host'
import { usageAfterReset } from '#shared/agent-usage/display/usage-after-reset'
import type { ProviderRateLimits } from '#shared/agent-usage/rate-limits/rate-limit-types'
import { ANTIGRAVITY_NO_USAGE_YET_NOTICE } from '../../../../shared/agent-usage/rate-limits/antigravity-statusline-usage'
import {
  ANTIGRAVITY_CLI_FALLBACK_CREDENTIAL_SOURCE,
  ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS,
  resetAntigravityCliFallbackStateForTests
} from './antigravity-cli-usage-fallback'
import { parseAntigravityCliUsageStdout } from './antigravity-cli-usage-response'
import { fetchAntigravityRateLimits, selectAgyStatusPorts } from './antigravity-usage-fetcher'
import {
  parseAntigravityUsageEnvelope,
  projectAntigravityUsageLimits
} from './antigravity-usage-response'
import {
  parseAntigravityQuotaSummary,
  parseAntigravityUserStatusQuota
} from './antigravity-user-status-quota'

const NOW = Date.parse('2026-11-27T05:00:00Z')
const RESET_5H = '2026-11-27T10:00:00Z'
const RESET_WEEKLY = '2026-12-04T05:00:00Z'

const status = (configs: unknown[], extra: Record<string, unknown> = {}) => ({
  userStatus: { ...extra, cascadeModelConfigData: { clientModelConfigs: configs } }
})

const quotaSummary = {
  response: {
    groups: [
      {
        displayName: 'Gemini Models',
        buckets: [
          {
            bucketId: 'gemini-weekly',
            window: 'weekly',
            remainingFraction: 0.68,
            resetTime: RESET_WEEKLY
          },
          {
            bucketId: 'gemini-5h',
            window: '5h',
            remainingFraction: 0.45,
            resetTime: RESET_5H
          }
        ]
      },
      {
        displayName: 'Claude and GPT models',
        buckets: [
          {
            bucketId: '3p-weekly',
            window: 'weekly',
            remainingFraction: 0.9,
            resetTime: RESET_WEEKLY
          },
          {
            bucketId: '3p-5h',
            window: '5h',
            // proto3 omits zero: exhausted bucket arrives with only resetTime.
            resetTime: RESET_5H
          }
        ]
      }
    ]
  }
}

describe('parseAntigravityQuotaSummary', () => {
  it('parses both weekly and 5h buckets in canonical order and picks the tightest window for each', () => {
    const reading = parseAntigravityQuotaSummary(quotaSummary)
    expect(reading?.buckets).toEqual([
      {
        name: 'Gemini 5h',
        usedPercent: 55,
        windowMinutes: 300,
        resetsAt: Date.parse(RESET_5H),
        resetDescription: null
      },
      {
        name: 'Gemini weekly',
        usedPercent: 32,
        windowMinutes: 10_080,
        resetsAt: Date.parse(RESET_WEEKLY),
        resetDescription: null
      },
      {
        name: 'Claude/GPT 5h',
        usedPercent: 100,
        windowMinutes: 300,
        resetsAt: Date.parse(RESET_5H),
        resetDescription: null
      },
      {
        name: 'Claude/GPT weekly',
        usedPercent: 10,
        windowMinutes: 10_080,
        resetsAt: Date.parse(RESET_WEEKLY),
        resetDescription: null
      }
    ])
    expect(reading?.session).toEqual({
      usedPercent: 100,
      windowMinutes: 300,
      resetsAt: Date.parse(RESET_5H),
      resetDescription: null
    })
    expect(reading?.weekly).toEqual({
      usedPercent: 32,
      windowMinutes: 10_080,
      resetsAt: Date.parse(RESET_WEEKLY),
      resetDescription: null
    })
  })

  it('signals noUsageYet when a valid response carries empty groups', () => {
    expect(parseAntigravityQuotaSummary({ response: { groups: [] } })).toEqual({
      session: null,
      weekly: null,
      buckets: [],
      noUsageYet: true
    })
  })

  it('ignores 1970-01-01 Unix-epoch sentinel reset times (antigravity-cli#2140)', () => {
    const reading = parseAntigravityQuotaSummary({
      groups: [
        {
          name: 'Claude and GPT models',
          buckets: [
            {
              id: '3p-5h',
              window: '5h',
              remaining_fraction: 1,
              reset_time: '1970-01-01T00:00:00Z'
            },
            {
              id: '3p-weekly',
              window: 'weekly',
              remaining_fraction: 0.75,
              reset_time: RESET_WEEKLY
            }
          ]
        }
      ]
    })
    expect(reading?.session).toEqual({
      usedPercent: 0,
      windowMinutes: 300,
      resetsAt: null,
      resetDescription: null
    })
    expect(reading?.weekly).toEqual({
      usedPercent: 25,
      windowMinutes: 10_080,
      resetsAt: Date.parse(RESET_WEEKLY),
      resetDescription: null
    })
  })
})

describe('parseAntigravityUserStatusQuota', () => {
  it('folds effort variants into one bucket per model at its most-used variant', () => {
    const reading = parseAntigravityUserStatusQuota(
      status(
        [
          {
            label: 'Gemini 4 Neon (High)',
            quotaInfo: { remainingFraction: 0.8, resetTime: RESET_5H }
          },
          {
            label: 'Gemini 4 Neon (Low)',
            quotaInfo: { remainingFraction: 0.25, resetTime: RESET_5H }
          },
          // proto3 JSON drops a zero fraction: exhausted.
          { label: 'Claude Opus 5.5 (High)', quotaInfo: { resetTime: RESET_5H } },
          { label: 'No quota model' }
        ],
        { email: 'owner@example.com' }
      )
    )

    expect(reading?.buckets).toEqual([
      {
        name: 'Gemini 4 Neon',
        usedPercent: 75,
        windowMinutes: 300,
        resetsAt: Date.parse(RESET_5H),
        resetDescription: null
      },
      {
        name: 'Claude Opus 5.5',
        usedPercent: 100,
        windowMinutes: 300,
        resetsAt: Date.parse(RESET_5H),
        resetDescription: null
      }
    ])
    expect(reading?.session?.usedPercent).toBe(100)
    expect(reading?.weekly).toBeNull()
    expect(reading?.email).toBe('owner@example.com')
  })

  it('rejects payloads without model configs', () => {
    expect(parseAntigravityUserStatusQuota({ userStatus: {} })).toBeNull()
    expect(parseAntigravityUserStatusQuota('nope')).toBeNull()
  })
})

describe('fetchAntigravityRateLimits', () => {
  it('reads RetrieveUserQuotaSummary for both 5h and weekly windows and enriches email from GetUserStatus', async () => {
    const limits = await fetchAntigravityRateLimits({
      now: () => NOW,
      listListeners: async () => [
        {
          host: '127.0.0.1',
          port: 4001,
          pid: 101,
          processName: 'agy',
          commandLine: '/usr/local/bin/agy'
        },
        {
          host: '127.0.0.1',
          port: 4002,
          pid: 102,
          processName: 'agy',
          commandLine: '/usr/local/bin/agy acp --dangerously-skip-permissions'
        }
      ],
      postQuotaSummary: async (port) => {
        expect(port).toBe(4002)
        return quotaSummary
      },
      postUserStatus: async () =>
        status([{ label: 'Gemini 4 Neon (High)', quotaInfo: { remainingFraction: 0.45 } }], {
          email: 'owner@example.com',
          planStatus: { planInfo: { planName: 'Pro' } }
        })
    })

    expect(limits.status).toBe('ok')
    expect(limits.session?.usedPercent).toBe(100)
    expect(limits.weekly?.usedPercent).toBe(32)
    expect(limits.buckets?.map((b) => b.name)).toEqual([
      'Gemini 5h',
      'Gemini weekly',
      'Claude/GPT 5h',
      'Claude/GPT weekly'
    ])
    expect(limits.planType).toBe('Pro')
    expect(limits.usageMetadata?.account).toEqual({ id: null, email: 'owner@example.com' })
  })

  it('returns clean 0% no-usage-yet state when RetrieveUserQuotaSummary returns empty groups', async () => {
    const limits = await fetchAntigravityRateLimits({
      now: () => NOW,
      listListeners: async () => [
        { host: '127.0.0.1', port: 4002, processName: 'agy', commandLine: 'agy acp' }
      ],
      postQuotaSummary: async () => ({ response: { groups: [] } }),
      postUserStatus: async () => null
    })

    expect(limits.status).toBe('ok')
    expect(limits.session?.usedPercent).toBe(0)
    expect(limits.weekly?.usedPercent).toBe(0)
    expect(limits.notice).toBe(ANTIGRAVITY_NO_USAGE_YET_NOTICE)
  })

  it('reads only loopback ports agy holds and falls back to GetUserStatus when summary fails', async () => {
    const asked: number[] = []
    const limits = await fetchAntigravityRateLimits({
      now: () => NOW,
      listListeners: async () => [
        { host: '127.0.0.1', port: 4000, processName: 'node' },
        { host: '0.0.0.0', port: 4001, processName: 'agy' },
        { host: '127.0.0.1', port: 4002, processName: 'agy' },
        { host: '127.0.0.1', port: 4003, processName: 'agy' }
      ],
      postQuotaSummary: async () => {
        throw new Error('404 Not Found')
      },
      postUserStatus: async (port) => {
        asked.push(port)
        if (port === 4002) {
          throw new Error('TLS port')
        }
        return status([{ label: 'Gemini 3.8 Flash (High)', quotaInfo: { remainingFraction: 0.6 } }])
      }
    })

    expect(asked).toEqual([4002, 4003])
    expect(limits.status).toBe('ok')
    expect(limits.session?.usedPercent).toBe(40)
    expect(limits.buckets?.map((bucket) => bucket.name)).toEqual(['Gemini 3.8 Flash'])
  })

  it('keeps the previous reading while no agy runs, until its window resets', async () => {
    const previous: ProviderRateLimits = {
      provider: 'antigravity',
      session: {
        usedPercent: 20,
        windowMinutes: 300,
        resetsAt: NOW + 60_000,
        resetDescription: null
      },
      weekly: {
        usedPercent: 12,
        windowMinutes: 10_080,
        resetsAt: NOW + 60_000,
        resetDescription: null
      },
      updatedAt: NOW - 60_000,
      error: null,
      status: 'ok'
    }
    const noAgy = { listListeners: async () => [], postUserStatus: async () => null }

    expect(await fetchAntigravityRateLimits({ ...noAgy, now: () => NOW, previous })).toBe(previous)
    const afterReset = await fetchAntigravityRateLimits({
      ...noAgy,
      now: () => NOW + 120_000,
      previous
    })
    expect(afterReset.status).toBe('unavailable')
    expect(afterReset.session).toBeNull()
    expect(afterReset.weekly).toBeNull()
  })

  it('emits antigravityQuota evidence from RetrieveUserQuotaSummary only when account switching is enabled', async () => {
    const resetTime = '2026-04-21T00:00:00Z'
    const baseOptions = {
      now: () => NOW,
      listListeners: async () => [
        { host: '127.0.0.1', port: 4002, processName: 'agy', commandLine: 'agy acp' }
      ],
      postQuotaSummary: async () => ({
        response: {
          groups: [
            {
              displayName: 'Gemini Models',
              buckets: [{ bucketId: 'gemini-weekly', remainingFraction: 0.25, resetTime }]
            }
          ]
        }
      }),
      postUserStatus: async () => null
    }

    const withoutSwitching = await fetchAntigravityRateLimits(baseOptions)
    expect(withoutSwitching.usageMetadata?.antigravityQuota).toBeUndefined()

    const withSwitching = await fetchAntigravityRateLimits({
      ...baseOptions,
      accountSwitchingEnabled: () => true
    })
    expect(withSwitching.usageMetadata?.antigravityQuota).toEqual({
      pool: 'gemini-weekly',
      remainingFraction: 0.25,
      resetsAt: Date.parse(resetTime)
    })
  })

  it('matches agy acp on every platform and skips interactive agy TUI ports', () => {
    expect(
      selectAgyStatusPorts([
        { host: '127.0.0.1', port: 1, processName: 'agy.exe', commandLine: 'agy.exe acp' },
        { host: '::1', port: 2, processName: 'agy' },
        { host: '127.0.0.1', port: 3, processName: 'agyx' },
        { host: '127.0.0.1', port: 4, processName: 'agy', commandLine: '/usr/local/bin/agy' }
      ])
    ).toEqual([1, 2])
  })
})

it('derives session/weekly rollups from Gemini buckets without letting exhausted 3P buckets overwrite them', () => {
  const reading = parseAntigravityUsageEnvelope({
    status: 'SUCCESS',
    command: {
      name: 'usage',
      data: {
        groups: [
          {
            name: 'Gemini Models',
            buckets: [
              {
                id: 'gemini-weekly',
                name: 'Weekly Limit Remaining',
                window: 'weekly',
                remaining_fraction: 0.26,
                reset_time: '2026-12-10T15:00:00Z',
                disabled: false
              }
            ]
          },
          {
            name: 'Claude and GPT models',
            buckets: [
              {
                id: '3p-weekly',
                name: 'Weekly Limit Remaining',
                window: 'weekly',
                remaining_fraction: 0,
                reset_time: '2026-12-09T15:00:00Z',
                disabled: false
              },
              {
                id: '3p-5h',
                name: 'Five Hour Limit Remaining',
                window: '5h',
                remaining_fraction: 0.5,
                reset_time: '2026-12-06T14:00:00Z',
                disabled: false
              }
            ]
          }
        ]
      }
    }
  })

  expect(reading?.weekly?.usedPercent).toBe(74)
  expect(reading?.weekly?.resetsAt).toBe(Date.parse('2026-12-10T15:00:00Z'))
  // 3p-5h must not leak into session when Gemini has no 5h bucket.
  expect(reading?.session).toBeNull()
  expect(reading?.buckets.map((bucket) => bucket.id)).toEqual([
    'gemini-weekly',
    '3p-weekly',
    '3p-5h'
  ])
})

describe('parseAntigravityUsageEnvelope disabled 5h buckets', () => {
  const envelope = (groups: unknown[]) => ({
    status: 'SUCCESS',
    command: { name: 'usage', data: { groups } }
  })
  const bucket = (id: string, window: 'weekly' | '5h', extra: Record<string, unknown> = {}) => ({
    id,
    name: window === '5h' ? 'Five Hour Limit Remaining' : 'Weekly Limit Remaining',
    window,
    ...extra
  })

  it('preserves a disabled 5h bucket as spent until its exhausted sibling weekly resets', () => {
    const geminiResetIso = '2026-12-20T00:00:00Z'
    const thirdPartyResetIso = '2026-12-19T12:00:00Z'
    const geminiReset = Date.parse(geminiResetIso)
    const thirdPartyReset = Date.parse(thirdPartyResetIso)
    const reading = parseAntigravityUsageEnvelope(
      envelope([
        {
          name: 'Gemini Models',
          buckets: [
            bucket('gemini-weekly', 'weekly', {
              remaining_fraction: 0,
              reset_time: geminiResetIso,
              disabled: false
            }),
            bucket('gemini-5h', '5h', {
              remaining_fraction: 1,
              reset_time: '1970-01-01T00:00:00Z',
              disabled: true
            })
          ]
        },
        {
          name: 'Claude and GPT models',
          buckets: [
            bucket('3p-weekly', 'weekly', {
              remaining_fraction: 0,
              reset_time: thirdPartyResetIso,
              disabled: false
            }),
            bucket('3p-5h', '5h', { disabled: true })
          ]
        }
      ])
    )

    expect(
      reading?.buckets.map(({ id, name, usedPercent, windowMinutes, resetsAt }) => ({
        id,
        name,
        usedPercent,
        windowMinutes,
        resetsAt
      }))
    ).toEqual([
      {
        id: 'gemini-weekly',
        name: 'Gemini Models · Weekly',
        usedPercent: 100,
        windowMinutes: 10_080,
        resetsAt: geminiReset
      },
      {
        id: 'gemini-5h',
        name: 'Gemini Models · Five Hour',
        usedPercent: 100,
        windowMinutes: 300,
        resetsAt: geminiReset
      },
      {
        id: '3p-weekly',
        name: 'Claude and GPT models · Weekly',
        usedPercent: 100,
        windowMinutes: 10_080,
        resetsAt: thirdPartyReset
      },
      {
        id: '3p-5h',
        name: 'Claude and GPT models · Five Hour',
        usedPercent: 100,
        windowMinutes: 300,
        resetsAt: thirdPartyReset
      }
    ])
    expect(reading?.session).toEqual({
      usedPercent: 100,
      windowMinutes: 300,
      resetsAt: geminiReset,
      resetDescription: null
    })

    const afterReset = usageAfterReset(
      projectAntigravityUsageLimits(reading!, geminiReset - 3_600_000),
      geminiReset
    )
    expect(afterReset.buckets?.map(({ id, usedPercent }) => ({ id, usedPercent }))).toEqual([
      { id: 'gemini-weekly', usedPercent: 0 },
      { id: 'gemini-5h', usedPercent: 0 },
      { id: '3p-weekly', usedPercent: 0 },
      { id: '3p-5h', usedPercent: 0 }
    ])
    expect(afterReset.session?.usedPercent).toBe(0)
    expect(afterReset.weekly?.usedPercent).toBe(0)
  })

  it('drops a disabled 5h bucket when its own group weekly cap is not exhausted', () => {
    const reading = parseAntigravityUsageEnvelope(
      envelope([
        {
          name: 'Gemini Models',
          buckets: [
            bucket('gemini-weekly', 'weekly', {
              remaining_fraction: 0,
              reset_time: '2026-12-20T00:00:00Z'
            })
          ]
        },
        {
          name: 'Claude and GPT models',
          buckets: [
            bucket('3p-weekly', 'weekly', {
              remaining_fraction: 0.8,
              reset_time: '2026-12-20T00:00:00Z'
            }),
            bucket('3p-5h', '5h', { remaining_fraction: 1, disabled: true })
          ]
        }
      ])
    )

    expect(
      reading?.buckets.map(({ id, name, usedPercent }) => ({ id, name, usedPercent }))
    ).toEqual([
      { id: 'gemini-weekly', name: 'Gemini Models', usedPercent: 100 },
      { id: '3p-weekly', name: 'Claude and GPT models', usedPercent: 20 }
    ])
    expect(reading?.session).toBeNull()
  })

  it('leaves weekly-only payloads without a 5h bucket unchanged even when spent', () => {
    const reading = parseAntigravityUsageEnvelope(
      envelope([
        {
          name: 'Gemini Models',
          buckets: [
            bucket('gemini-weekly', 'weekly', {
              remaining_fraction: 0,
              reset_time: '2026-12-20T00:00:00Z'
            })
          ]
        }
      ])
    )

    expect(reading?.buckets.map(({ id, usedPercent }) => ({ id, usedPercent }))).toEqual([
      { id: 'gemini-weekly', usedPercent: 100 }
    ])
    expect(reading?.session).toBeNull()
    expect(reading?.weekly?.usedPercent).toBe(100)
  })
})

function cliUsageJson(options?: {
  gemini5hRemaining?: number
  geminiWeeklyRemaining?: number
  reset5h?: string
  resetWeekly?: string
}): string {
  return JSON.stringify({
    conversation_id: '',
    status: 'SUCCESS',
    duration_seconds: 0,
    num_turns: 0,
    command: {
      name: 'usage',
      data: {
        groups: [
          {
            name: 'Gemini Models',
            buckets: [
              {
                id: 'gemini-weekly',
                window: 'weekly',
                remaining_fraction: options?.geminiWeeklyRemaining ?? 0.91,
                reset_time: options?.resetWeekly ?? RESET_WEEKLY
              },
              {
                id: 'gemini-5h',
                window: '5h',
                remaining_fraction: options?.gemini5hRemaining ?? 0.97,
                reset_time: options?.reset5h ?? RESET_5H
              }
            ]
          },
          {
            name: 'Claude and GPT models',
            buckets: [
              {
                id: '3p-weekly',
                window: 'weekly',
                remaining_fraction: 1,
                reset_time: '1970-01-01T00:00:00Z'
              },
              {
                id: '3p-5h',
                window: '5h',
                remaining_fraction: 1,
                reset_time: '1970-01-01T00:00:00Z'
              }
            ]
          }
        ]
      }
    }
  })
}

describe('agy usage CLI fallback', () => {
  beforeEach(() => {
    resetAntigravityCliFallbackStateForTests()
  })

  it('parses `agy usage --output-format json` output and strips 1970-01-01 reset times', () => {
    const parsed = parseAntigravityCliUsageStdout(`${cliUsageJson()}\n`)
    expect(parsed.envelopeError).toBeNull()
    expect(parsed.reading?.buckets).toEqual([
      {
        name: 'Gemini 5h',
        usedPercent: 3,
        windowMinutes: 300,
        resetsAt: Date.parse(RESET_5H),
        resetDescription: null
      },
      {
        name: 'Gemini weekly',
        usedPercent: 9,
        windowMinutes: 10_080,
        resetsAt: Date.parse(RESET_WEEKLY),
        resetDescription: null
      },
      {
        name: 'Claude/GPT 5h',
        usedPercent: 0,
        windowMinutes: 300,
        resetsAt: null,
        resetDescription: null
      },
      {
        name: 'Claude/GPT weekly',
        usedPercent: 0,
        windowMinutes: 10_080,
        resetsAt: null,
        resetDescription: null
      }
    ])
  })

  it('gates fallback on agy >= 1.5.22, caches --version, sets AGY_CLI_DISABLE_AUTO_UPDATE, and never runs -p /usage', async () => {
    let version = '1.5.21'
    let mtimeMs = 1000
    const calls: { args: readonly string[]; env?: NodeJS.ProcessEnv; timeoutMs?: number | null }[] =
      []
    const runCommand: typeof runProcess = async (spec) => {
      calls.push({ args: [...(spec.args ?? [])], env: spec.env, timeoutMs: spec.timeoutMs })
      if (spec.args?.[0] === '--version') {
        return { code: 0, signal: null, stdout: `${version}\n`, stderr: '', timedOut: false }
      }
      return { code: 0, signal: null, stdout: `${cliUsageJson()}\n`, stderr: '', timedOut: false }
    }
    const baseOptions = {
      allowCliFallback: true,
      listListeners: async () => [],
      resolveCommand: async () => '/usr/local/bin/agy',
      resolveEnvironment: async () => ({ PATH: '/usr/local/bin' }),
      resolveCwd: () => '/tmp',
      statBinary: async () => ({ mtimeMs, size: 1234 }),
      runCommand
    }

    // 1.5.21: checks --version once, never spawns `agy usage` or `-p /usage`.
    const onOld = await fetchAntigravityRateLimits({ ...baseOptions, now: () => NOW })
    expect(onOld.status).toBe('unavailable')
    expect(calls.map((c) => c.args)).toEqual([['--version']])
    expect(calls[0]?.env?.AGY_CLI_DISABLE_AUTO_UPDATE).toBe('true')

    // Second call with unchanged binary stat hits the version cache (0 extra spawns).
    await fetchAntigravityRateLimits({ ...baseOptions, now: () => NOW + 1000 })
    expect(calls).toHaveLength(1)

    // Binary updated to 1.5.22: cache invalidates, runs `agy usage --output-format json` without --print-timeout.
    version = '1.5.22'
    mtimeMs = 2000
    const onNew = await fetchAntigravityRateLimits({ ...baseOptions, now: () => NOW + 2000 })
    expect(onNew.status).toBe('ok')
    expect(onNew.session?.usedPercent).toBe(3)
    expect(onNew.weekly?.usedPercent).toBe(9)
    expect(onNew.usageMetadata?.credentialSource).toBe(ANTIGRAVITY_CLI_FALLBACK_CREDENTIAL_SOURCE)
    expect(calls.map((c) => c.args)).toEqual([
      ['--version'],
      ['--version'],
      ['usage', '--output-format', 'json']
    ])
    expect(calls[2]?.env?.AGY_CLI_DISABLE_AUTO_UPDATE).toBe('true')
    expect(calls[2]?.timeoutMs).toBeGreaterThan(0)
  })

  it('enforces a 15-minute cadence for automatic fallback polls and allows explicit manual refresh', async () => {
    let usageRuns = 0
    const runCommand: typeof runProcess = async (spec) => {
      if (spec.args?.[0] === '--version') {
        return { code: 0, signal: null, stdout: '1.5.22\n', stderr: '', timedOut: false }
      }
      usageRuns += 1
      return {
        code: 0,
        signal: null,
        stdout: `${cliUsageJson({ gemini5hRemaining: 1 - usageRuns * 0.1 })}\n`,
        stderr: '',
        timedOut: false
      }
    }
    const baseOptions = {
      allowCliFallback: true,
      listListeners: async () => [],
      resolveCommand: async () => '/usr/local/bin/agy',
      resolveEnvironment: async () => ({ PATH: '/usr/local/bin' }),
      resolveCwd: () => '/tmp',
      statBinary: async () => ({ mtimeMs: 5000, size: 100 }),
      runCommand
    }

    const first = await fetchAntigravityRateLimits({ ...baseOptions, now: () => NOW })
    expect(first.status).toBe('ok')
    expect(first.session?.usedPercent).toBe(10)
    expect(usageRuns).toBe(1)

    // Within 15 minutes, automatic poll is throttled and preserves `previous`.
    const throttled = await fetchAntigravityRateLimits({
      ...baseOptions,
      now: () => NOW + ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS - 1_000,
      previous: first
    })
    expect(throttled).toBe(first)
    expect(usageRuns).toBe(1)

    // Explicit manual refresh (`force: true`) runs immediately despite cadence.
    const forced = await fetchAntigravityRateLimits({
      ...baseOptions,
      now: () => NOW + 60_000,
      previous: first,
      force: true
    })
    expect(forced.status).toBe('ok')
    expect(forced.session?.usedPercent).toBe(20)
    expect(usageRuns).toBe(2)

    // After 15 minutes from the last run, automatic poll is allowed again.
    const afterInterval = await fetchAntigravityRateLimits({
      ...baseOptions,
      now: () => NOW + 60_000 + ANTIGRAVITY_CLI_FALLBACK_INTERVAL_MS,
      previous: forced
    })
    expect(afterInterval.status).toBe('ok')
    expect(afterInterval.session?.usedPercent).toBe(30)
    expect(usageRuns).toBe(3)
  })

  it('always prefers live ACP loopback over CLI fallback', async () => {
    let cliCalled = false
    const limits = await fetchAntigravityRateLimits({
      allowCliFallback: true,
      force: true,
      now: () => NOW,
      listListeners: async () => [
        { host: '127.0.0.1', port: 4002, pid: 102, processName: 'agy', commandLine: 'agy acp' }
      ],
      postQuotaSummary: async () => quotaSummary,
      postUserStatus: async () => null,
      resolveCommand: async () => {
        cliCalled = true
        return '/usr/local/bin/agy'
      },
      runCommand: async () => {
        cliCalled = true
        return { code: 0, signal: null, stdout: `${cliUsageJson()}\n`, stderr: '', timedOut: false }
      }
    })
    expect(limits.status).toBe('ok')
    expect(limits.session?.usedPercent).toBe(100)
    expect(limits.usageMetadata?.credentialSource).toBe('antigravity-cli')
    expect(cliCalled).toBe(false)
  })

  it('surfaces redacted stderr errors when `agy usage` fails without stdout JSON', async () => {
    const limits = await fetchAntigravityRateLimits({
      allowCliFallback: true,
      now: () => NOW,
      listListeners: async () => [],
      resolveCommand: async () => '/usr/local/bin/agy',
      resolveEnvironment: async () => ({ PATH: '/usr/local/bin' }),
      resolveCwd: () => '/tmp',
      statBinary: async () => ({ mtimeMs: 9000, size: 100 }),
      runCommand: async (spec) => {
        if (spec.args?.[0] === '--version') {
          return { code: 0, signal: null, stdout: '1.5.22\n', stderr: '', timedOut: false }
        }
        return {
          code: 1,
          signal: null,
          stdout: '',
          stderr:
            'Error: retrieving quota summary: connection refused (Authorization: Bearer secret-token-123)\n',
          timedOut: false
        }
      }
    })
    expect(limits.status).toBe('error')
    expect(limits.error).toContain('agy reported: retrieving quota summary: connection refused')
    expect(limits.error).not.toContain('secret-token-123')
  })
})
