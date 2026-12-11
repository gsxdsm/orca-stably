// The owner's answers to secret requests. The desktop's click (this host's windows, or a paired
// desktop Orca) is signed here with this host's key; a phone must send its own Face ID-gated
// signature, which the broker checks against the phone's enrolled key. Agents never get here.
import { callSecretBroker } from '../../shared/secrets/secret-broker-client'
import type {
  SecretBrokerStatus,
  SecretChoice,
  SecretRequestView,
  SecretSignature
} from '../../shared/secrets/secret-broker-protocol'
import {
  secretAdminMessage,
  secretDecisionMessage,
  type SecretAdminAction
} from '../../shared/secrets/secret-signed-message'
import { SECRET_GRANT_MINUTE_CHOICES } from '../../shared/secrets/secret-limits'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { InvalidArgumentError, type RpcContext } from '../runtime/rpc/core'
import { ownerOnly } from '../runtime/rpc/methods/bots-caller-gates'
import { secretHostKey } from './secret-host-key'

const ONLY_OWNER = 'Only your owner answers secret requests, in Orca.'
const PHONE_NEEDS_FACE_ID = 'Answer secret requests in the Orca app on your phone, with Face ID.'

/** A phone's own signature, or this host's for a desktop click. */
async function signedBy(
  context: RpcContext,
  signed: SecretSignature | undefined,
  message: (signedAt: number) => Uint8Array
): Promise<SecretSignature> {
  ownerOnly(context, ONLY_OWNER)
  if (context.clientKind === 'mobile') {
    if (!signed) {
      throw new InvalidArgumentError(PHONE_NEEDS_FACE_ID)
    }
    return signed
  }
  const key = await secretHostKey()
  const signedAt = Date.now()
  return { keyId: key.keyId, signedAt, signature: key.sign(message(signedAt)) }
}

export async function decideSecretRequest(
  runtime: OrcaRuntimeService,
  context: RpcContext,
  params: {
    requestId: string
    choice: SecretChoice
    grantMinutes?: number | null
    pauseMinutes?: number | null
    signed?: SecretSignature
  }
): Promise<SecretRequestView> {
  ownerOnly(context, ONLY_OWNER)
  const grantMinutes = params.choice === 'chat' ? (params.grantMinutes ?? null) : null
  if (
    params.choice === 'chat' &&
    !SECRET_GRANT_MINUTE_CHOICES.some((minutes) => minutes === grantMinutes)
  ) {
    throw new InvalidArgumentError('Pick 15 min, 1 h or 4 h.')
  }
  const pauseMinutes = params.choice === 'deny' ? (params.pauseMinutes ?? null) : null
  const [view] = await callSecretBroker<SecretRequestView[]>({
    method: 'view',
    requestIds: [params.requestId]
  })
  if (!view) {
    throw new InvalidArgumentError('That secret request is gone.')
  }
  const auth = await signedBy(context, params.signed, (signedAt) =>
    secretDecisionMessage({
      requestId: view.requestId,
      requestHash: view.requestHash,
      choice: params.choice,
      grantMinutes,
      pauseMinutes,
      signedAt
    })
  )
  const decided = await callSecretBroker<SecretRequestView>({
    method: 'decide',
    requestId: params.requestId,
    choice: params.choice,
    grantMinutes,
    pauseMinutes,
    auth
  })
  runtime.notifyBotsChanged({ kinds: ['settings'] })
  return decided
}

export async function secretAdmin(
  runtime: OrcaRuntimeService,
  context: RpcContext,
  action: SecretAdminAction,
  target: string,
  signed: SecretSignature | undefined
): Promise<void> {
  const auth = await signedBy(context, signed, (signedAt) =>
    secretAdminMessage(action, target, signedAt)
  )
  await callSecretBroker(
    action === 'unlock' ? { method: 'unlock', auth } : { method: 'unpause', botId: target, auth }
  )
  runtime.notifyBotsChanged({ kinds: ['settings'] })
}

export type SecretAccessStatus = {
  broker: SecretBrokerStatus | null
  /** Why the broker couldn't be read: not set up, or another failure. */
  error: { code: string; message: string } | null
  hostKey: { keyId: string; publicKey: string; enrolled: boolean } | null
  /** The one sudo command that enrols this host's key, for Settings to show. */
  enrollCommand: string | null
}

export async function secretAccessStatus(runtime: OrcaRuntimeService): Promise<SecretAccessStatus> {
  const [broker, key] = await Promise.all([
    callSecretBroker<SecretBrokerStatus>({ method: 'status' }).then(
      (status) => ({ status, error: null }),
      (error: unknown) => ({
        status: null,
        error: {
          code: error instanceof Error && 'code' in error ? String(error.code) : 'failed',
          message: error instanceof Error ? error.message : 'The secret broker failed.'
        }
      })
    ),
    secretHostKey().catch(() => null)
  ])
  const enrolled = Boolean(key && broker.status?.approvers.some((entry) => entry.id === key.keyId))
  const name = runtime.readMachineName().replace(/[^A-Za-z0-9 ._-]/g, '')
  return {
    broker: broker.status,
    error: broker.error,
    hostKey: key ? { keyId: key.keyId, publicKey: key.publicKey, enrolled } : null,
    enrollCommand: key
      ? `sudo /Library/OrcaSecrets/enroll-approver.sh add --id ${key.keyId} --kind host --name "${name || 'Orca'}" --key ${key.publicKey}`
      : null
  }
}
