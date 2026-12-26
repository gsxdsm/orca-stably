import type { ProviderProcessLaunch } from '../../provider-process/provider-process-launch'
import type { AcpStructuredConnection, ConnectAcpAgent } from '../process/acp-structured-connection'

export type AcpPreparedConnection = {
  envOverlay?: Readonly<Record<string, string>>
  wrapConnection?: <C extends object>(connection: C) => C
  close?: () => Promise<void>
}

export type AcpPrepareConnection = (input: {
  env: Readonly<Record<string, string>>
  mode: 'chat' | 'listing'
}) => Promise<AcpPreparedConnection | null>

export function wrapPreparedAcpConnection<C extends object>(
  prepared: AcpPreparedConnection | null,
  connection: C
): C {
  return prepared?.wrapConnection ? prepared.wrapConnection(connection) : connection
}

export async function prepareAcpListingConnection(
  prepare: AcpPrepareConnection | undefined,
  env: Readonly<Record<string, string>>
): Promise<{ wrap: <C extends object>(c: C) => C; close: () => Promise<void> }> {
  const prepared = prepare ? await prepare({ env, mode: 'listing' }).catch(() => null) : null
  return {
    wrap: <C extends object>(c: C) => (prepared?.wrapConnection ? prepared.wrapConnection(c) : c),
    close: async () => {
      await prepared?.close?.().catch(() => undefined)
    }
  }
}

export async function prepareAcpChatConnection(
  prepare: AcpPrepareConnection | undefined,
  env: Readonly<Record<string, string>> | undefined,
  release: (() => Promise<void>) | undefined
): Promise<{
  prepared: AcpPreparedConnection | null
  releaseAll: (() => Promise<void>) | undefined
}> {
  const prepared =
    prepare && env
      ? await prepare({ env, mode: 'chat' }).catch((error: unknown) => {
          void release?.().catch(() => undefined)
          throw error
        })
      : null
  const releaseAll =
    release || prepared?.close
      ? async () => {
          await prepared?.close?.().catch(() => undefined)
          await release?.().catch(() => undefined)
        }
      : undefined
  return { prepared, releaseAll }
}

export function applyPreparedAcpConnection<
  Connection extends Pick<AcpStructuredConnection, 'onExit'>
>(
  baseConnect: ConnectAcpAgent<Connection>,
  prepared: AcpPreparedConnection | null
): ConnectAcpAgent<Connection> {
  if (!prepared) {
    return baseConnect
  }
  return (processLaunch: ProviderProcessLaunch, options) => {
    const overlay = prepared.envOverlay
    const nextLaunch = overlay
      ? {
          ...processLaunch,
          env: { ...processLaunch.env, ...overlay },
          ...(processLaunch.envToDelete
            ? { envToDelete: processLaunch.envToDelete.filter((key) => !(key in overlay)) }
            : {})
        }
      : processLaunch
    const connection = baseConnect(nextLaunch, options)
    return prepared.wrapConnection ? prepared.wrapConnection(connection) : connection
  }
}

export async function connectPreparedAcpLaunch<
  Connection extends Pick<AcpStructuredConnection, 'onExit'> = AcpStructuredConnection
>(
  deps: {
    spec: { privateTempDirectory?: true; prepareConnection?: AcpPrepareConnection }
    connect: ConnectAcpAgent<Connection>
  },
  launch: { release?: () => Promise<void>; env?: Readonly<Record<string, string>> },
  closedBeforeSpawn: () => void,
  connectPrivateTemp: () => Promise<ConnectAcpAgent<Connection>>,
  releaseWithChild: (
    connect: ConnectAcpAgent<Connection>,
    release: (() => Promise<void>) | undefined
  ) => ConnectAcpAgent<Connection>
): Promise<ConnectAcpAgent<Connection>> {
  const { prepared, releaseAll } = await prepareAcpChatConnection(
    deps.spec.prepareConnection,
    launch.env,
    launch.release
  )
  const baseConnect = deps.spec.privateTempDirectory
    ? await connectPrivateTemp().catch((error: unknown) => {
        void releaseAll?.().catch(() => undefined)
        throw error
      })
    : (...args: Parameters<ConnectAcpAgent<Connection>>) => {
        closedBeforeSpawn()
        return deps.connect(...args)
      }
  return releaseWithChild(applyPreparedAcpConnection(baseConnect, prepared), releaseAll)
}
