// `orca secret run|reveal`: ask the owner for 1Password values through Orca's approval card, then
// run one command with them in its environment (output masked) or, for reveal, print the value.
// The value comes straight from orca-secretd over its socket; it never passes through Orca.
import { StringDecoder } from 'node:string_decoder'
import { spawnProcess } from '@orca/process-host'
import {
  readInjectedAgentSessionId,
  readInjectedBotToken
} from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { secretRefLabel } from '../../shared/bots/secret-request-card'
import { callSecretBroker } from '../../shared/secrets/secret-broker-client'
import type {
  SecretMode,
  SecretRequestOpened,
  SecretWaitResult
} from '../../shared/secrets/secret-broker-protocol'
import {
  SECRET_NOT_APPROVED_EXIT_CODE,
  SECRET_WAIT_DEFAULT_SECONDS
} from '../../shared/secrets/secret-limits'
import { SecretOutputMasker } from '../../shared/secrets/secret-output-masker'
import type { RuntimeClient } from '../runtime/client'
import { RuntimeClientError } from '../runtime/connection/types'

export type SecretAsk = { ref: string; envName: string | null }

export type SecretRunPlan = {
  asks: SecretAsk[]
  mode: SecretMode
  why: string
  itemNumber: number | null
  waitSeconds: number
  argv: string[]
  cwd: string
}

type Opened = Exclude<SecretRequestOpened, { status: 'refused' }> & { socketPath?: string }

export class SecretNotApproved extends Error {
  readonly exitCode = SECRET_NOT_APPROVED_EXIT_CODE
}

function say(line: string): void {
  process.stderr.write(`${line}\n`)
}

async function ask(client: RuntimeClient, plan: SecretRunPlan, one: SecretAsk): Promise<Opened> {
  const callerSessionId = readInjectedAgentSessionId()
  if (!callerSessionId) {
    throw new RuntimeClientError('invalid_argument', "Run this from a bot's chat.")
  }
  const botToken = readInjectedBotToken()
  const { result } = await client.call<SecretRequestOpened & { socketPath?: string }>(
    'bots.secrets.ask',
    {
      ...(botToken ? { botToken } : {}),
      callerSessionId,
      ref: one.ref,
      mode: plan.mode,
      envName: one.envName,
      argv: plan.argv,
      cwd: plan.cwd,
      why: plan.why,
      itemNumber: plan.itemNumber,
      waitSeconds: plan.waitSeconds
    }
  )
  if (result.status === 'refused') {
    const until = result.until ? ` until ${new Date(result.until).toLocaleTimeString()}` : ''
    throw new SecretNotApproved(`not approved: ${result.message}${until}`)
  }
  return result
}

async function approved(opened: Opened, label: string): Promise<void> {
  if (opened.status === 'approved') {
    say(`Using your owner's chat grant for ${label}.`)
    return
  }
  const minutes = Math.round((opened.view.expiresAt - Date.now()) / 60_000)
  say(`Asked your owner for ${label} in Orca; waiting up to ${minutes} min for an answer…`)
  const settled = await callSecretBroker<SecretWaitResult>(
    { method: 'wait', requestId: opened.requestId, claim: opened.claim },
    { socketPath: opened.socketPath, timeoutMs: null }
  )
  if (settled.status === 'approved') {
    say(`Approved by ${settled.view.decidedBy ?? 'your owner'}.`)
    return
  }
  const reason =
    settled.status === 'expired'
      ? `expired after ${Math.round(settled.view.facts.waitSeconds / 60)} min with no answer, so Orca denied it`
      : settled.view.pausedUntil
        ? 'denied; your asks are paused for a while'
        : 'denied'
  throw new SecretNotApproved(
    `not approved: ${label} ${reason}. Tell your owner instead of asking again.`
  )
}

async function fetchValue(opened: Opened): Promise<string> {
  const { value } = await callSecretBroker<{ value: string }>(
    { method: 'fetch', requestId: opened.requestId, claim: opened.claim },
    { socketPath: opened.socketPath }
  )
  return value
}

/** Asks for every ref at once (one card each) and resolves with the values once all are approved. */
async function approvedValues(
  client: RuntimeClient,
  plan: SecretRunPlan
): Promise<{ opened: Opened[]; values: string[] }> {
  const opened = await Promise.all(plan.asks.map((one) => ask(client, plan, one)))
  await Promise.all(
    opened.map((entry, index) => approved(entry, secretRefLabel(plan.asks[index].ref)))
  )
  const values = await Promise.all(opened.map(fetchValue))
  return { opened, values }
}

function pipeMasked(
  from: NodeJS.ReadableStream,
  to: NodeJS.WritableStream,
  masker: SecretOutputMasker
): Promise<void> {
  const decoder = new StringDecoder('utf8')
  from.on('data', (chunk: Buffer) => to.write(masker.push(decoder.write(chunk))))
  return new Promise((resolve) =>
    from.on('end', () => {
      to.write(masker.push(decoder.end()) + masker.flush())
      resolve()
    })
  )
}

export async function runWithSecrets(client: RuntimeClient, plan: SecretRunPlan): Promise<number> {
  const { opened, values } = await approvedValues(client, plan)
  const env: NodeJS.ProcessEnv = { ...process.env }
  plan.asks.forEach((one, index) => {
    if (one.envName) {
      env[one.envName] = values[index]
    }
  })
  const started = Date.now()
  const child = spawnProcess({
    program: plan.argv[0],
    args: plan.argv.slice(1),
    cwd: plan.cwd,
    env,
    stdio: ['inherit', 'pipe', 'pipe']
  })
  const masker = () => new SecretOutputMasker(values)
  const piped = Promise.all([
    child.stdout ? pipeMasked(child.stdout, process.stdout, masker()) : Promise.resolve(),
    child.stderr ? pipeMasked(child.stderr, process.stderr, masker()) : Promise.resolve()
  ])
  const code = await new Promise<number>((resolve) => {
    child.on('error', (error) => {
      say(`Could not run ${plan.argv[0]}: ${error.message}`)
      resolve(127)
    })
    child.on('close', (exit, signal) => resolve(exit ?? (signal ? 128 : 1)))
  })
  await piped
  await Promise.all(
    opened.map((entry) =>
      callSecretBroker(
        {
          method: 'complete',
          requestId: entry.requestId,
          claim: entry.claim,
          exitCode: code,
          durationMs: Date.now() - started
        },
        { socketPath: entry.socketPath }
      ).catch(() => undefined)
    )
  )
  return code
}

/** Reveal: the value itself, on stdout, after its own red-warning card. */
export async function revealSecret(client: RuntimeClient, plan: SecretRunPlan): Promise<void> {
  const { values } = await approvedValues(client, plan)
  process.stdout.write(`${values.join('\n')}\n`)
}

export const SECRET_DEFAULT_WAIT_SECONDS = SECRET_WAIT_DEFAULT_SECONDS
