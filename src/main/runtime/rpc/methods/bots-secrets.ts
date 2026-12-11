// `bots.secrets.*`: a bot asks for a 1Password secret; the owner answers, revokes, locks and reads the
// audit log. Every call goes on to orca-secretd, which alone holds the service-account token.
import { callSecretBroker } from '../../../../shared/secrets/secret-broker-client'
import type {
  SecretAuditLine,
  SecretGrantView,
  SecretRefEntry,
  SecretRequestView
} from '../../../../shared/secrets/secret-broker-protocol'
import {
  SecretsAsk,
  SecretsAudit,
  SecretsCaller,
  SecretsDecide,
  SecretsRevoke,
  SecretsUnlock,
  SecretsUnpause,
  SecretsView
} from '../../../../shared/rpc-contract/bots-secrets-params'
import { askForSecret } from '../../../secrets/secret-requests'
import {
  decideSecretRequest,
  secretAccessStatus,
  secretAdmin
} from '../../../secrets/secret-owner-answers'
import { defineMethod } from '../core'
import { ownerOnly } from './bots-caller-gates'

const OWNER = 'Only your owner changes secret access, in Orca.'

export const BOT_SECRETS_METHODS = [
  defineMethod({
    name: 'bots.secrets.ask',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsAsk,
    handler: (params, context) => askForSecret(context.runtime, params, context.pairedDeviceId)
  }),
  defineMethod({
    name: 'bots.secrets.refs',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsCaller,
    handler: () => callSecretBroker<SecretRefEntry[]>({ method: 'refs' }, { timeoutMs: 120_000 })
  }),
  defineMethod({
    name: 'bots.secrets.status',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, context) => secretAccessStatus(context.runtime)
  }),
  defineMethod({
    name: 'bots.secrets.view',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsView,
    handler: ({ requestIds }) =>
      callSecretBroker<SecretRequestView[]>({ method: 'view', requestIds })
  }),
  defineMethod({
    name: 'bots.secrets.decide',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsDecide,
    handler: (params, context) => decideSecretRequest(context.runtime, context, params)
  }),
  defineMethod({
    name: 'bots.secrets.grants',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: () => callSecretBroker<SecretGrantView[]>({ method: 'grants' })
  }),
  defineMethod({
    name: 'bots.secrets.revoke',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsRevoke,
    handler: async ({ grantId }, context) => {
      ownerOnly(context, OWNER)
      await callSecretBroker({ method: 'revoke', grantId })
      context.runtime.notifyBotsChanged({ kinds: ['settings'] })
      return { revoked: grantId }
    }
  }),
  defineMethod({
    name: 'bots.secrets.lock',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, context) => {
      ownerOnly(context, OWNER)
      await callSecretBroker({ method: 'lock' })
      context.runtime.notifyBotsChanged({ kinds: ['settings'] })
      return { locked: true }
    }
  }),
  defineMethod({
    name: 'bots.secrets.unlock',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsUnlock,
    handler: async (params, context) => {
      await secretAdmin(context.runtime, context, 'unlock', '', params?.signed)
      return { locked: false }
    }
  }),
  defineMethod({
    name: 'bots.secrets.unpause',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsUnpause,
    handler: async ({ botId, signed }, context) => {
      await secretAdmin(context.runtime, context, 'unpause', botId, signed)
      return { unpaused: botId }
    }
  }),
  defineMethod({
    name: 'bots.secrets.audit',
    permission: 'workspace',
    share: 'not-shared',
    params: SecretsAudit,
    handler: (params, context) => {
      ownerOnly(context, OWNER)
      return callSecretBroker<SecretAuditLine[]>({ method: 'audit', limit: params.limit ?? 200 })
    }
  })
]
