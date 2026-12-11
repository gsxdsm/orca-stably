// A secret request as the phone's card reads it: the broker's view by id and the host's secret access
// (which approver keys are enrolled), read again every few seconds while it waits for an answer.
import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import * as z from 'zod'
import type { RpcClient } from '../../../../transport/rpc/rpc-client-contract'
import {
  bindDeferredRpcOperation,
  defineRpcOperation
} from '../../../../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../../../../transport/rpc/rpc-operation-result-reader'

const ViewSchema = z.looseObject({
  requestId: z.string(),
  requestHash: z.string(),
  status: z.string(),
  facts: z.looseObject({
    ref: z.string(),
    mode: z.enum(['inject', 'reveal']),
    envName: z.string().nullable(),
    argv: z.array(z.string()),
    cwd: z.string(),
    why: z.string(),
    botId: z.string(),
    botName: z.string(),
    host: z.string()
  }),
  expiresAt: z.number(),
  choice: z.string().nullable(),
  decidedBy: z.string().nullable(),
  grant: z
    .looseObject({ grantId: z.string(), expiresAt: z.number(), reads: z.number() })
    .nullable(),
  pausedUntil: z.number().nullable(),
  lastUsedAt: z.number().nullable()
})
export type MobileSecretRequestView = z.infer<typeof ViewSchema>

const StatusSchema = z.looseObject({
  broker: z
    .looseObject({
      locked: z.boolean(),
      approvers: z.array(z.looseObject({ id: z.string(), name: z.string() }))
    })
    .nullable()
})
export type MobileSecretAccess = z.infer<typeof StatusSchema>

const secretViewRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.secrets.view',
    method: 'bots.secrets.view',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('secret-view', z.array(ViewSchema))
  })
)

const secretStatusRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.secrets.status',
    method: 'bots.secrets.status',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('secret-status', StatusSchema)
  })
)

export const secretDecide = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.secrets.decide',
    method: 'bots.secrets.decide',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('secret-decide', ViewSchema)
  })
)

export const secretRevoke = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.secrets.revoke',
    method: 'bots.secrets.revoke',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('secret-revoke', z.looseObject({}))
  })
)

export const secretUnpause = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'bots.secrets.unpause',
    method: 'bots.secrets.unpause',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('secret-unpause', z.looseObject({}))
  })
)

const POLL_MS = 4000

export function useMobileSecretRequest(
  client: RpcClient | null,
  requestId: string
): {
  view: MobileSecretRequestView | null
  access: MobileSecretAccess | null
  /** The host couldn't read the request: the broker is down or forgot it. */
  unread: boolean
  reread: () => void
} {
  const [view, setView] = useState<MobileSecretRequestView | null>(null)
  const [access, setAccess] = useState<MobileSecretAccess | null>(null)
  const [unread, setUnread] = useState(false)
  const [tick, setTick] = useState(0)
  const reread = useCallback(() => setTick((value) => value + 1), [])

  useEffect(() => {
    if (!client) {
      return
    }
    let live = true
    void Promise.all([
      secretViewRead
        .request(client, { requestIds: [requestId] })
        .then((response) => secretViewRead.interpret(response)[0] ?? null)
        .catch(() => undefined),
      secretStatusRead
        .request(client)
        .then((response) => secretStatusRead.interpret(response))
        .catch(() => null)
    ]).then(([read, status]) => {
      if (!live) {
        return
      }
      // A failed read keeps what the card last showed.
      if (read !== undefined) {
        setView(read)
      }
      setUnread(read === undefined || read === null)
      if (status) {
        setAccess(status)
      }
    })
    return () => {
      live = false
    }
  }, [client, requestId, tick])

  const waiting = view === null || view.status === 'pending'
  useEffect(() => {
    if (!client || !waiting) {
      return
    }
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') {
        reread()
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [client, waiting, reread])

  return { view, access, unread, reread }
}
