// A bot's 1Password asks, between its CLI and orca-secretd: Orca names the bot from its run's token,
// signs the request with this host's key, draws the card in the bot's chat and pushes the owner's
// phones. Values never pass through here: the bot's command fetches its value from the broker itself.
import { createHash } from 'node:crypto'
import type { Bot } from '../../shared/bot-types'
import { secretRequestCardBody, secretRefLabel } from '../../shared/bots/secret-request-card'
import { chatPaneKey } from '../../shared/agent-session/view/structured-agent-session-projection'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { callSecretBroker, secretBrokerSocketPath } from '../../shared/secrets/secret-broker-client'
import type {
  SecretRequestFacts,
  SecretRequestOpened,
  SecretWaitResult
} from '../../shared/secrets/secret-broker-protocol'
import { SECRET_WAIT_DEFAULT_SECONDS } from '../../shared/secrets/secret-limits'
import {
  secretRequestCanonical,
  secretRequestMessage
} from '../../shared/secrets/secret-signed-message'
import { BOT_TOKEN_ENDED, botOfToken } from '../bots/bot-of-caller'
import { botOfSession } from '../bots/bot-session-tabs'
import { noteInChat, writeInChat } from '../bots/bot-chat-status-line'
import { runtimeBotOwnerNotice } from '../bots/bot-could-not-finish'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { InvalidArgumentError } from '../runtime/rpc/core'
import { secretHostKey } from './secret-host-key'

export type SecretAskParams = {
  botToken?: string
  callerSessionId: string
  ref: string
  mode: 'inject' | 'reveal'
  envName: string | null
  argv: string[]
  cwd: string
  why: string
  itemNumber?: number | null
  waitSeconds?: number
}

/** What the bot's CLI gets: the request and its claim, which only that command uses to fetch. */
export type SecretAskResult = SecretRequestOpened & { socketPath?: string }

export function secretRequestHash(facts: SecretRequestFacts): string {
  return createHash('sha512').update(secretRequestCanonical(facts), 'utf8').digest('hex')
}

/** The bot behind a CLI call, by its run's token, and the chat of it the call came from. */
function askingBot(
  runtime: OrcaRuntimeService,
  params: { botToken?: string; callerSessionId: string },
  pairedDeviceId: string | undefined
): { bot: Bot; chatId: string } {
  runtime.bots.assertEnabled()
  const caller = botOfToken(runtime, params.botToken, pairedDeviceId)
  if (caller.kind === 'ended') {
    throw new InvalidArgumentError(BOT_TOKEN_ENDED)
  }
  if (caller.kind !== 'bot') {
    throw new InvalidArgumentError("Only bots ask for secrets; run this from a bot's chat.")
  }
  const { bot } = caller
  const own = botOfSession(runtime.bots, params.callerSessionId)?.id === bot.id
  const chatId = own ? params.callerSessionId : bot.chatSessionId
  if (!chatId) {
    throw new InvalidArgumentError("Run this from the bot's chat.")
  }
  return { bot, chatId }
}

function pushTheOwner(
  runtime: OrcaRuntimeService,
  bot: Bot,
  chatId: string,
  facts: SecretRequestFacts,
  requestId: string
): void {
  const what = secretRefLabel(facts.ref)
  const command = facts.argv.join(' ').slice(0, 80)
  runtimeBotOwnerNotice(runtime).notify({
    id: `secret-request:${requestId}`,
    title:
      facts.mode === 'reveal' ? `${bot.name} asks to see a secret` : `${bot.name} wants a secret`,
    // Item and field names only, never a value.
    body:
      facts.mode === 'reveal'
        ? `${what} · “${facts.why}”`
        : `${what}, for ${command} · “${facts.why}”`,
    worktreeId: folderWorkspaceKey(bot.folderWorkspaceId),
    paneKey: chatPaneKey(chatId)
  })
}

/** Refresh every card once the request settles (answered, expired or locked). */
function watch(runtime: OrcaRuntimeService, requestId: string, claim: string): void {
  void callSecretBroker<SecretWaitResult>({ method: 'wait', requestId, claim }, { timeoutMs: null })
    .catch(() => null)
    .then(() => runtime.notifyBotsChanged({ kinds: ['settings'] }))
}

export async function askForSecret(
  runtime: OrcaRuntimeService,
  params: SecretAskParams,
  pairedDeviceId: string | undefined
): Promise<SecretAskResult> {
  const { bot, chatId } = askingBot(runtime, params, pairedDeviceId)
  const facts: SecretRequestFacts = {
    ref: params.ref,
    mode: params.mode,
    envName: params.mode === 'inject' ? params.envName : null,
    argv: params.argv,
    cwd: params.cwd,
    why: params.why,
    botId: bot.id,
    botName: bot.name,
    chatId,
    chatTitle: null,
    itemNumber: params.itemNumber ?? null,
    host: runtime.readMachineName(),
    waitSeconds: params.waitSeconds ?? SECRET_WAIT_DEFAULT_SECONDS
  }
  const key = await secretHostKey()
  const signedAt = Date.now()
  const opened = await callSecretBroker<SecretRequestOpened>({
    method: 'request',
    facts,
    auth: {
      keyId: key.keyId,
      signedAt,
      signature: key.sign(secretRequestMessage(secretRequestHash(facts), signedAt))
    }
  })
  if (opened.status === 'refused') {
    return opened
  }
  if (opened.status === 'pending') {
    writeInChat(
      chatId,
      secretRequestCardBody({
        requestId: opened.requestId,
        botId: bot.id,
        botName: bot.name,
        ref: facts.ref,
        mode: facts.mode,
        envName: facts.envName
      }),
      'secret-request'
    )
    pushTheOwner(runtime, bot, chatId, facts, opened.requestId)
    watch(runtime, opened.requestId, opened.claim)
  } else {
    const grant = opened.view.grant
    const left = grant ? Math.max(0, Math.round((grant.expiresAt - Date.now()) / 60_000)) : 0
    noteInChat(
      chatId,
      `Used the chat grant for ${secretRefLabel(facts.ref)} (${left} min left) for: ${facts.argv.join(' ').slice(0, 120)}`
    )
  }
  runtime.notifyBotsChanged({ kinds: ['settings'] })
  return { ...opened, socketPath: secretBrokerSocketPath() }
}
