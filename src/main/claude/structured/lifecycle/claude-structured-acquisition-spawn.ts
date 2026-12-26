import { withoutBlockedFullAccessWords } from '../../../../shared/agent-launch/permissions/agent-full-access-args'
import {
  claudeChatConnectionOpener,
  keptClaudeAgentRelay
} from '../../relay/claude-kept-agent-connection'
import { withAgentSessionCreatePhase } from '../../../observability/agent-session-instrumentation'
import { withClaudeConfigDirEnv } from '../launch/claude-config-dir-pin'
import { allowedClaudeLaunchOptions } from '../launch/claude-structured-permission-options'
import {
  defaultClaudeConfigDirLaunchQueue,
  resolveClaudeLaunchConfigDirKey,
  withClaudeConfigDirLaunchLock
} from '../launch/claude-config-dir-launch-queue'
import type { ClaudeAcquisitionLaunch } from '../launch/claude-structured-acquisition-launch'
import type { ClaudeNamingGeneration } from '../../conversation-naming/claude-naming-generation'
import type { ClaudeInitProof } from '../startup/claude-structured-init-proof'
import type * as sessionState from '../claude-structured-session-state'
import type { StructuredAgentSessionAcquireInput } from '../../../native-chat/agent-session-wire/providers/structured-agent-session-adapter'

export function openLockedClaudeAcquisitionConnection(args: {
  sessionId: string
  input: StructuredAgentSessionAcquireInput
  deps: sessionState.ClaudeStructuredSessionAdapterDeps
  acquisitions: sessionState.ClaudeAcquisitionRegistry
  attempt: sessionState.ClaudeAcquisitionAttempt
  launch: ClaudeAcquisitionLaunch
  naming?: ClaudeNamingGeneration
  initProof: ClaudeInitProof
  handlers: Parameters<ReturnType<typeof claudeChatConnectionOpener>>[1]
  bindJournal: (connection: sessionState.ClaudeSession['connection']) => void
}): Promise<sessionState.ClaudeSession['connection']> {
  const { sessionId, input, deps, acquisitions, attempt, launch, naming, initProof } = args
  const openChat = claudeChatConnectionOpener(sessionId, deps.openConnection, launch)
  const spawnEnv = withClaudeConfigDirEnv(launch.env, launch.claudeConfigDir)
  return withClaudeConfigDirLaunchLock(
    deps.launchQueue ?? defaultClaudeConfigDirLaunchQueue,
    resolveClaudeLaunchConfigDirKey(spawnEnv, launch.claudeConfigDir),
    async () => {
      acquisitions.assertCurrent(sessionId, attempt)
      const connection = await withAgentSessionCreatePhase('spawn', input.recordPhase, () =>
        openChat(
          {
            pathToClaudeCodeExecutable: launch.pathToClaudeCodeExecutable,
            // Again after the waits: a team rule can arrive while the launch resolves.
            prefixArgs:
              launch.prefixArgs &&
              withoutBlockedFullAccessWords(
                'claude',
                [...launch.prefixArgs],
                launch.configuredProgram
              ),
            options: allowedClaudeLaunchOptions(launch.options),
            cwd: launch.cwd,
            env: spawnEnv,
            ...(launch.beforeSpawn ? { beforeSpawn: launch.beforeSpawn } : {}),
            ...(launch.envToDelete ? { envToDelete: launch.envToDelete } : {})
          },
          args.handlers
        )
      )
      attempt.connection = connection
      naming?.attach(connection)
      args.bindJournal(connection)
      acquisitions.assertCurrent(sessionId, attempt)
      await connection.spawned
      return {
        result: connection,
        immediateRelease: Boolean(keptClaudeAgentRelay(connection)),
        settleSignals: [initProof.promise, connection.exited]
      }
    }
  )
}
