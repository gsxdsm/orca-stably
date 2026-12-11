// The broker's owner controls: status, views, revoke, lock and unlock, unpause, refs.
import type {
  SecretBrokerStatus,
  SecretRefEntry,
  SecretRequestView,
  SecretSignature
} from '../../shared/secrets/secret-broker-protocol'
import { requestView } from './secret-broker-request'

import { SecretBrokerStore } from './secret-broker-store'

export class SecretBrokerAdmin extends SecretBrokerStore {
  status(): SecretBrokerStatus {
    const now = this.deps.now()
    return {
      protocol: 1,
      backend: this.deps.backend.kind,
      vault: this.deps.vault,
      locked: this.locked,
      approvers: this.deps.approvers().map(({ id, name, kind }) => ({ id, name, kind })),
      pending: [...this.requests.values()].filter((request) => request.status === 'pending').length,
      grants: this.liveGrants().length,
      pausedBots: [...this.pauses.entries()]
        .filter(([, until]) => until > now)
        .map(([botId, until]) => ({ botId, until }))
    }
  }

  views(requestIds: string[]): SecretRequestView[] {
    this.sweep()
    return requestIds.flatMap((id) => {
      const request = this.requests.get(id)
      return request ? [requestView(request, this.grants)] : []
    })
  }

  /** Revoking only takes access away, so it needs no signature. */
  revoke(grantId: string): void {
    const grant = this.grants.get(grantId)
    if (grant && !grant.revoked) {
      grant.revoked = true
      this.deps.audit({ at: this.deps.now(), event: 'revoked', grantId, botId: grant.botId })
    }
  }

  /** The panic button: refuses every request and read until a signed unlock. */
  lock(): void {
    this.locked = true
    for (const grant of this.grants.values()) {
      grant.revoked = true
    }
    for (const request of this.requests.values()) {
      if (request.status === 'pending') {
        this.settle(request, 'denied', 'locked')
      }
    }
    this.persist()
    this.deps.audit({ at: this.deps.now(), event: 'locked' })
  }

  unlock(auth: SecretSignature): void {
    const approver = this.checkAdmin('unlock', '', auth)
    this.locked = false
    this.persist()
    this.deps.audit({ at: this.deps.now(), event: 'unlocked', decidedBy: approver.name })
  }

  unpause(botId: string, auth: SecretSignature): void {
    const approver = this.checkAdmin('unpause', botId, auth)
    this.pauses.delete(botId)
    this.botAsks(botId).denialsInRow = 0
    this.persist()
    this.deps.audit({ at: this.deps.now(), event: 'unpaused', botId, decidedBy: approver.name })
  }

  refs(): Promise<SecretRefEntry[]> {
    return this.deps.backend.refs()
  }
}
