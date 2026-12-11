// One call to orca-secretd over its Unix socket: a JSON line out, a JSON line back.
import { createConnection } from 'node:net'
import { SECRET_BROKER_DEFAULT_SOCKET } from './secret-limits'
import type { SecretBrokerCall, SecretBrokerReply } from './secret-broker-protocol'

const MAX_REPLY_BYTES = 4 * 1024 * 1024

export class SecretBrokerError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

export function secretBrokerSocketPath(env: NodeJS.ProcessEnv = process.env): string {
  return env.ORCA_SECRETD_SOCKET?.trim() || SECRET_BROKER_DEFAULT_SOCKET
}

export function callSecretBroker<T>(
  call: SecretBrokerCall,
  options: { socketPath?: string; timeoutMs?: number | null } = {}
): Promise<T> {
  const socketPath = options.socketPath ?? secretBrokerSocketPath()
  const timeoutMs = options.timeoutMs === undefined ? 30_000 : options.timeoutMs
  return new Promise<T>((resolve, reject) => {
    const socket = createConnection(socketPath)
    let buffered = ''
    let settled = false
    const finish = (error: Error | null, value?: T): void => {
      if (settled) {
        return
      }
      settled = true
      if (timer) {
        clearTimeout(timer)
      }
      socket.destroy()
      if (error) {
        reject(error)
      } else {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the broker's reply shape is fixed per method by the protocol.
        resolve(value as T)
      }
    }
    const timer =
      timeoutMs === null
        ? null
        : setTimeout(
            () => finish(new SecretBrokerError('timeout', 'The secret broker did not answer.')),
            timeoutMs
          )
    socket.setEncoding('utf8')
    socket.on('connect', () => socket.write(`${JSON.stringify(call)}\n`))
    socket.on('data', (chunk: string) => {
      buffered += chunk
      if (buffered.length > MAX_REPLY_BYTES) {
        finish(new SecretBrokerError('too-large', 'The secret broker reply was too large.'))
        return
      }
      const end = buffered.indexOf('\n')
      if (end === -1) {
        return
      }
      try {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the broker's reply shape is fixed per method by the protocol.
        const reply = JSON.parse(buffered.slice(0, end)) as SecretBrokerReply<T>
        if (reply.ok) {
          finish(null, reply.result)
        } else {
          finish(new SecretBrokerError(reply.error, reply.message))
        }
      } catch {
        finish(new SecretBrokerError('bad-reply', 'The secret broker sent an unreadable reply.'))
      }
    })
    socket.on('error', (error: NodeJS.ErrnoException) => {
      const unreachable = error.code === 'ENOENT' || error.code === 'ECONNREFUSED'
      finish(
        unreachable
          ? new SecretBrokerError(
              'not-set-up',
              'Secret access is not set up on this computer (no orca-secretd).'
            )
          : new SecretBrokerError(error.code ?? 'socket', error.message)
      )
    })
    socket.on('close', () =>
      finish(new SecretBrokerError('closed', 'The secret broker closed the connection.'))
    )
  })
}
