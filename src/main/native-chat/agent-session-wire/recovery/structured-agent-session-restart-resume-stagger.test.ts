import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_RESTART_RESUME_STAGGER_MS,
  resumeStructuredAgentSessionsFromRestart,
  StructuredAgentSessionResumeAdmission
} from './structured-agent-session-restart-resume-runner'
import type { StructuredAgentSessionResumeCandidate } from './structured-agent-session-restart-resume-set'

function candidate(
  sessionId: string,
  state: 'working' | 'done' = 'working'
): StructuredAgentSessionResumeCandidate {
  return {
    sessionId,
    workspaceId: 'ws-1',
    agent: 'claude',
    work: { kind: 'turn', id: `turn-${sessionId}` },
    trigger: 'update',
    recordedAt: 1,
    latestPrompt: 'continue',
    executionHostId: 'local',
    workspaceKind: 'folder',
    activity: { state, prompts: [], tasks: [] }
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('resumeStructuredAgentSessionsFromRestart stagger', () => {
  it('staggers batch recovery launches instead of firing all candidates in the same tick', async () => {
    vi.useFakeTimers()
    const startTime = Date.now()
    const started: { sessionId: string; at: number }[] = []

    const promise = resumeStructuredAgentSessionsFromRestart(
      {
        admission: new StructuredAgentSessionResumeAdmission(6),
        consumeMarker: async () => true,
        resume: async (sessionId) => {
          started.push({ sessionId, at: Date.now() - startTime })
        }
      },
      [candidate('done-1', 'done'), candidate('mid-1', 'working'), candidate('mid-2', 'working')],
      'owner-batch'
    )

    // Only the first prioritized mid-turn candidate starts immediately; others wait for stagger delays.
    await vi.advanceTimersByTimeAsync(0)
    expect(started).toEqual([{ sessionId: 'mid-1', at: 0 }])

    await vi.advanceTimersByTimeAsync(DEFAULT_RESTART_RESUME_STAGGER_MS - 1)
    expect(started).toEqual([{ sessionId: 'mid-1', at: 0 }])

    await vi.advanceTimersByTimeAsync(1)
    expect(started).toEqual([
      { sessionId: 'mid-1', at: 0 },
      { sessionId: 'mid-2', at: DEFAULT_RESTART_RESUME_STAGGER_MS }
    ])

    await vi.advanceTimersByTimeAsync(DEFAULT_RESTART_RESUME_STAGGER_MS)
    const outcomes = await promise
    expect(outcomes.map((o) => [o.sessionId, o.outcome])).toEqual([
      ['done-1', 'resumed'],
      ['mid-1', 'resumed'],
      ['mid-2', 'resumed']
    ])
    expect(started).toEqual([
      { sessionId: 'mid-1', at: 0 },
      { sessionId: 'mid-2', at: DEFAULT_RESTART_RESUME_STAGGER_MS },
      { sessionId: 'done-1', at: DEFAULT_RESTART_RESUME_STAGGER_MS * 2 }
    ])
  })

  it('supports zero stagger delay for fast test execution', async () => {
    const sleepCalls: number[] = []
    const outcomes = await resumeStructuredAgentSessionsFromRestart(
      {
        admission: new StructuredAgentSessionResumeAdmission(6),
        consumeMarker: async () => true,
        resume: async () => {},
        staggerDelayMs: 0,
        sleep: async (ms) => {
          sleepCalls.push(ms)
        }
      },
      [candidate('s-1'), candidate('s-2')],
      'owner-zero'
    )
    expect(sleepCalls).toEqual([])
    expect(outcomes.map((o) => o.outcome)).toEqual(['resumed', 'resumed'])
  })
})
