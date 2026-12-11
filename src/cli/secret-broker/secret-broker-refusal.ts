// Why the broker refuses to even open a request: locked, a bad ref, a paused bot or a rate limit.
import type {
  SecretRequestFacts,
  SecretRequestOpened
} from '../../shared/secrets/secret-broker-protocol'
import {
  parseSecretRef,
  SECRET_MAX_ASKS_PER_BOT_PER_HOUR,
  SECRET_MAX_PENDING_PER_BOT
} from '../../shared/secrets/secret-limits'

const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/

type Refused = Extract<SecretRequestOpened, { status: 'refused' }>

export function secretRequestRefusal(
  facts: SecretRequestFacts,
  context: {
    locked: boolean
    vault: string
    pausedUntil: number | null
    now: number
    pending: number
    asksThisHour: number
  }
): Refused | null {
  if (context.locked) {
    return { status: 'refused', reason: 'locked', message: 'Your owner locked secret access.' }
  }
  const ref = parseSecretRef(facts.ref)
  if (!ref || ref.vault !== context.vault) {
    return {
      status: 'refused',
      reason: 'bad-ref',
      message: `Bots can only read op://${context.vault}/<item>/<field> refs.`
    }
  }
  if (facts.mode === 'inject' ? !facts.envName || !ENV_NAME.test(facts.envName) : facts.envName) {
    return { status: 'refused', reason: 'bad-ref', message: 'Name one environment variable.' }
  }
  if (context.pausedUntil && context.pausedUntil > context.now) {
    return {
      status: 'refused',
      reason: 'paused',
      message: 'Your owner denied this bot several times; its asks are paused.',
      until: context.pausedUntil
    }
  }
  if (context.pending >= SECRET_MAX_PENDING_PER_BOT) {
    return {
      status: 'refused',
      reason: 'too-many-pending',
      message: `This bot already has ${context.pending} secret requests waiting for an answer.`
    }
  }
  if (context.asksThisHour >= SECRET_MAX_ASKS_PER_BOT_PER_HOUR) {
    return {
      status: 'refused',
      reason: 'hourly-limit',
      message: `This bot asked for secrets ${context.asksThisHour} times this hour; try later.`
    }
  }
  return null
}
