// Built-in `ask_question` MCP server for Goose ACP sessions: exposes `ask_question` through Orca's
// own CLI launcher (`orca mcp ask-question`) so it works identically in Electron dev, packaged
// macOS/Windows apps, and Linux `orcad` containers.
import { access } from 'node:fs/promises'
import type { AcpOwnMcpServersLoader } from '../acp/launch/acp-launch-contract'
import type { McpServer } from '../acp/generated/acp-protocol.generated'
import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { thisAppOrcaCliLauncher } from '../cli/launchers/this-app-orca-cli-launcher'
import { cmdShimArguments } from '../windows/windows-cmd-shim-command'

export const GOOSE_ASK_QUESTION_MCP_SERVER_NAME = 'orca_ui'
const ASK_QUESTION_ARGS = ['mcp', 'ask-question'] as const

export type GooseAskQuestionMcpDeps = {
  resolveLauncher?: () => string | null
  fileExists?: (path: string) => Promise<boolean>
  platform?: NodeJS.Platform
}

function defaultResolveLauncher(): string | null {
  if (!hasAppEnvironment()) {
    return null
  }
  return thisAppOrcaCliLauncher(getAppEnvironment().getPath('userData'))
}

async function defaultFileExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}

export function createGooseAskQuestionMcpServers(
  deps: GooseAskQuestionMcpDeps = {}
): AcpOwnMcpServersLoader {
  const resolveLauncher = deps.resolveLauncher ?? defaultResolveLauncher
  const fileExists = deps.fileExists ?? defaultFileExists
  const platform = deps.platform ?? process.platform

  return async (): Promise<McpServer[]> => {
    const launcher = resolveLauncher()
    if (!launcher || !(await fileExists(launcher))) {
      return []
    }
    const viaCmd = platform === 'win32' && /\.(cmd|bat)$/i.test(launcher)
    return [
      {
        name: GOOSE_ASK_QUESTION_MCP_SERVER_NAME,
        command: viaCmd ? 'cmd' : launcher,
        args: viaCmd
          ? ['/c', launcher, ...cmdShimArguments(ASK_QUESTION_ARGS)]
          : [...ASK_QUESTION_ARGS],
        env: []
      }
    ]
  }
}

export const gooseAskQuestionMcpServers: AcpOwnMcpServersLoader = createGooseAskQuestionMcpServers()
