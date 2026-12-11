// The broker's requests: opening, waiting, deciding and reading. Everything that decides whether a
// value leaves the broker is here or in its store; the socket server only parses lines and calls it.
// Values are read from the backend at fetch time and never kept.
import type {
  SecretChoice,
  SecretRequestFacts,
  SecretRequestOpened,
  SecretRequestView,
  SecretSignature,
  SecretWaitResult
} from '../../shared/secrets/secret-broker-protocol'
import {
  SECRET_DENIALS_TO_PAUSE,
  SECRET_FETCH_WINDOW_MS,
  SECRET_GRANT_DEFAULT_MINUTES,
  SECRET_GRANT_MAX_MINUTES,
  SECRET_GRANT_MAX_READS,
  SECRET_PAUSE_MINUTES,
  SECRET_WAIT_DEFAULT_SECONDS,
  SECRET_WAIT_MAX_SECONDS
} from '../../shared/secrets/secret-limits'
import {
  secretDecisionMessage,
  secretRequestCanonical,
  secretRequestMessage
} from '../../shared/secrets/secret-signed-message'
import { secretForms } from '../../shared/secrets/secret-output-masker'
import {
  auditFacts,
  lastUseKey,
  requestView,
  type BrokerGrant,
  type BrokerRequest
} from './secret-broker-request'
import { secretRequestRefusal } from './secret-broker-refusal'

import { SecretBrokerAdmin } from './secret-broker-admin'
import { SecretBrokerRefusal } from './secret-broker-store'

export class SecretBrokerState extends SecretBrokerAdmin {
  request(facts: SecretRequestFacts, auth: SecretSignature): SecretRequestOpened {
    const now = this.deps.now()
    const hash = this.deps.hash(secretRequestCanonical(facts))
    this.checkSignature(auth, ['host'], secretRequestMessage(hash, auth.signedAt))
    const bot = this.botAsks(facts.botId)
    bot.askTimes = bot.askTimes.filter((at) => at > now - 60 * 60_000)
    const refused = secretRequestRefusal(facts, {
      locked: this.locked,
      vault: this.deps.vault,
      pausedUntil: this.pauses.get(facts.botId) ?? null,
      now,
      pending: [...this.requests.values()].filter(
        (request) => request.status === 'pending' && request.facts.botId === facts.botId
      ).length,
      asksThisHour: bot.askTimes.length
    })
    if (refused) {
      this.deps.audit({ ...auditFacts(facts), at: now, event: 'refused', reason: refused.reason })
      return refused
    }
    bot.askTimes.push(now)
    const id = this.deps.randomId()
    const waitSeconds = Math.min(
      Math.max(facts.waitSeconds || SECRET_WAIT_DEFAULT_SECONDS, 30),
      SECRET_WAIT_MAX_SECONDS
    )
    const request: BrokerRequest = {
      id,
      facts: { ...facts, waitSeconds },
      hash,
      claim: this.deps.randomId() + this.deps.randomId(),
      status: 'pending',
      createdAt: now,
      expiresAt: now + waitSeconds * 1000,
      choice: null,
      decidedBy: null,
      decidedAt: null,
      grantId: null,
      fetched: false,
      pausedUntil: null,
      lastUsedAt: this.lastUse.get(lastUseKey(facts.botId, facts.ref)) ?? null,
      waiters: new Set(),
      cancelTimer: null
    }
    this.requests.set(id, request)
    this.deps.audit({ ...auditFacts(facts), at: now, event: 'requested', requestId: id })
    const grant = facts.mode === 'inject' ? this.liveGrantFor(facts) : null
    if (grant) {
      request.status = 'approved'
      request.choice = 'chat'
      request.decidedBy = grant.approvedBy
      request.decidedAt = now
      request.grantId = grant.grantId
      this.deps.audit({
        at: now,
        event: 'granted-by-chat',
        requestId: id,
        grantId: grant.grantId,
        botId: facts.botId
      })
      return {
        status: 'approved',
        requestId: id,
        claim: request.claim,
        view: requestView(request, this.grants)
      }
    }
    request.cancelTimer = this.deps.setTimer(() => this.expire(id), request.expiresAt - now)
    return {
      status: 'pending',
      requestId: id,
      claim: request.claim,
      view: requestView(request, this.grants)
    }
  }

  /** Resolves when the request leaves pending (or at once if it already has). */
  wait(requestId: string, claim: string): Promise<SecretWaitResult> {
    const request = this.claimed(requestId, claim)
    if (request.status !== 'pending') {
      return Promise.resolve({ status: request.status, view: requestView(request, this.grants) })
    }
    return new Promise((resolve) => {
      const done = (): void => {
        request.waiters.delete(done)
        resolve({ status: request.status, view: requestView(request, this.grants) })
      }
      request.waiters.add(done)
    })
  }

  decide(
    requestId: string,
    choice: SecretChoice,
    grantMinutes: number | null,
    pauseMinutes: number | null,
    auth: SecretSignature
  ): SecretRequestView {
    const request = this.requests.get(requestId)
    if (!request) {
      throw new SecretBrokerRefusal('not-found', 'No such secret request.')
    }
    const approver = this.checkSignature(
      auth,
      ['host', 'phone'],
      secretDecisionMessage({
        requestId,
        requestHash: request.hash,
        choice,
        grantMinutes,
        pauseMinutes,
        signedAt: auth.signedAt
      })
    )
    if (request.status !== 'pending') {
      throw new SecretBrokerRefusal('settled', 'This request was already answered.')
    }
    if (choice === 'chat' && request.facts.mode === 'reveal') {
      throw new SecretBrokerRefusal('bad-choice', 'Reveal requests can only be allowed once.')
    }
    const now = this.deps.now()
    request.choice = choice
    request.decidedBy = approver.name
    request.decidedAt = now
    request.cancelTimer?.()
    const bot = this.botAsks(request.facts.botId)
    if (choice === 'deny') {
      request.status = 'denied'
      bot.denialsInRow += 1
      const pause =
        pauseMinutes && pauseMinutes > 0
          ? Math.min(pauseMinutes, 24 * 60)
          : bot.denialsInRow >= SECRET_DENIALS_TO_PAUSE
            ? SECRET_PAUSE_MINUTES
            : 0
      if (pause > 0) {
        request.pausedUntil = now + pause * 60_000
        this.pauses.set(request.facts.botId, request.pausedUntil)
        bot.denialsInRow = 0
        this.persist()
      }
    } else {
      request.status = 'approved'
      bot.denialsInRow = 0
      if (choice === 'chat') {
        const minutes = Math.min(
          Math.max(grantMinutes ?? SECRET_GRANT_DEFAULT_MINUTES, 1),
          SECRET_GRANT_MAX_MINUTES
        )
        const grant: BrokerGrant = {
          grantId: this.deps.randomId(),
          botId: request.facts.botId,
          botName: request.facts.botName,
          chatId: request.facts.chatId,
          ref: request.facts.ref,
          expiresAt: now + minutes * 60_000,
          reads: 0,
          maxReads: SECRET_GRANT_MAX_READS,
          approvedBy: approver.name,
          revoked: false
        }
        this.grants.set(grant.grantId, grant)
        request.grantId = grant.grantId
      }
    }
    this.deps.audit({
      at: now,
      event: choice === 'deny' ? 'denied' : 'approved',
      requestId,
      botId: request.facts.botId,
      ref: request.facts.ref,
      choice,
      decidedBy: approver.name,
      ...(request.grantId ? { grantId: request.grantId } : {})
    })
    this.wake(request)
    return requestView(request, this.grants)
  }

  /** The value, for an approved request's own command. */
  async fetch(requestId: string, claim: string): Promise<string> {
    const request = this.claimed(requestId, claim)
    const now = this.deps.now()
    if (request.status !== 'approved') {
      throw new SecretBrokerRefusal('not-approved', `This request is ${request.status}.`)
    }
    if (this.locked) {
      throw new SecretBrokerRefusal('locked', 'Secret access is locked.')
    }
    if (request.fetched || now - (request.decidedAt ?? 0) > SECRET_FETCH_WINDOW_MS) {
      throw new SecretBrokerRefusal('used', 'This approval was already used or has run out.')
    }
    const grant = request.grantId ? this.grants.get(request.grantId) : null
    if (grant && (grant.revoked || grant.expiresAt <= now || grant.reads >= grant.maxReads)) {
      throw new SecretBrokerRefusal('revoked', 'The grant covering this request has ended.')
    }
    request.fetched = true
    const value = await this.deps.backend.read(request.facts.ref)
    const forms = secretForms(value)
    const asked = [...request.facts.argv, request.facts.why, request.facts.cwd].join('\n')
    if (forms.some((form) => asked.includes(form))) {
      this.deps.audit({ at: now, event: 'refused', requestId, reason: 'value-in-request' })
      throw new SecretBrokerRefusal(
        'value-in-request',
        'The command or reason already contains the secret value, so Orca refused.'
      )
    }
    if (grant) {
      grant.reads += 1
    }
    this.lastUse.set(lastUseKey(request.facts.botId, request.facts.ref), now)
    this.deps.audit({
      at: now,
      event: 'read',
      requestId,
      botId: request.facts.botId,
      ref: request.facts.ref,
      mode: request.facts.mode,
      ...(request.grantId ? { grantId: request.grantId } : {})
    })
    return value
  }

  complete(requestId: string, claim: string, exitCode: number | null, durationMs: number): void {
    const request = this.claimed(requestId, claim)
    this.deps.audit({
      at: this.deps.now(),
      event: 'completed',
      requestId,
      botId: request.facts.botId,
      exitCode,
      durationMs
    })
  }
}
