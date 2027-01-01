import {
  RuntimeConnectionChangedBeforeSendError,
  unwrapRuntimeRpcResult
} from '../../../runtime/rpc/calls/runtime-rpc-result'
import type { PreloadApi } from '../../../../../preload/api-types'
import type { WebRuntimeSubscribeOptions } from './web-runtime-subscription-contract'
import {
  parseExecutionHostId,
  toRuntimeExecutionHostId
} from '#shared/execution-host/execution-host'
import type { ExecutionHostId } from '#shared/execution-host/execution-host'
import {
  pairingEnvironmentId,
  parseRelayedWslHostEnvironmentId,
  relayedWslExecutionHost
} from '#shared/remote-runtime/relay/relayed-wsl-host-id'
import type { Repo } from '#shared/repository/repo-types'
import type { RuntimeRpcResponse } from '#shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { RuntimeStatus } from '#shared/remote-runtime/session-graph/runtime-session-contracts'
import type { Worktree } from '#shared/worktree/types'
import {
  getClientForEnvironment,
  observeWebRuntimeStatus,
  manuallyDisconnectedEnvironmentIds,
  manuallyDisconnectedResponse,
  requireActiveEnvironment,
  resolveEnvironment,
  runtimeCallQueuePool,
  updateEnvironmentFromResponse
} from './web-runtime-session'
import { gitWriteRpcResponseTimeoutMs } from '#shared/git/commands/git-write-rpc-timeout'
import type { RpcResultByMethod } from '#shared/rpc-contract/rpc-result-by-method'
import type { RpcSendParams } from '#shared/rpc-contract/rpc-send-params'
import type {
  ParamsThen,
  TypedReplyMethod,
  UntypedReplyMethod
} from '#shared/rpc-contract/rpc-typed-call'
import { callPinnedToRuntime } from './web-runtime-pinned-call'

export type WebRuntimeResultCaller = {
  <Method extends TypedReplyMethod>(
    method: Method,
    ...rest: ParamsThen<RpcSendParams<Method>, [timeoutMs?: number]>
  ): Promise<RpcResultByMethod[Method]>
  <TResult, Method extends string = string>(
    method: UntypedReplyMethod<Method, string>,
    params?: unknown,
    timeoutMs?: number
  ): Promise<TResult>
}

export type WebRuntimeEnvelopeCaller = {
  <Method extends TypedReplyMethod>(
    method: Method,
    ...rest: ParamsThen<RpcSendParams<Method>, [timeoutMs?: number]>
  ): Promise<RuntimeRpcResponse<RpcResultByMethod[Method]>>
  <TResult, Method extends string = string>(
    method: UntypedReplyMethod<Method, string>,
    params?: unknown,
    timeoutMs?: number
  ): Promise<RuntimeRpcResponse<TResult>>
}

export async function callRuntimeEnvelope<Method extends TypedReplyMethod>(
  method: Method,
  ...rest: ParamsThen<
    RpcSendParams<Method>,
    [timeoutMs?: number, responseTimeoutMs?: number, beforeSend?: () => void]
  >
): Promise<RuntimeRpcResponse<RpcResultByMethod[Method]>>
export async function callRuntimeEnvelope<TResult = unknown, Method extends string = string>(
  method: UntypedReplyMethod<Method, string>,
  params?: unknown,
  timeoutMs?: number,
  responseTimeoutMs?: number,
  beforeSend?: () => void
): Promise<RuntimeRpcResponse<TResult>>
export async function callRuntimeEnvelope<TResult = unknown>(
  method: string,
  params?: unknown,
  timeoutMs?: number,
  responseTimeoutMs = gitWriteRpcResponseTimeoutMs(method),
  beforeSend?: () => void
): Promise<RuntimeRpcResponse<TResult>> {
  const environment = requireActiveEnvironment()
  if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
    return manuallyDisconnectedResponse(environment)
  }
  const response = await runtimeCallQueuePool.enqueue(
    environment.id,
    method,
    () => {
      if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
        return Promise.resolve(manuallyDisconnectedResponse(environment))
      }
      beforeSend?.()
      return getClientForEnvironment(environment).call(method, params, {
        beforeSend,
        timeoutMs,
        ...(responseTimeoutMs !== undefined ? { responseTimeoutMs } : {})
      })
    },
    0,
    undefined,
    params
  )
  if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
    return manuallyDisconnectedResponse(environment)
  }
  updateEnvironmentFromResponse(environment, response)
  return response as RuntimeRpcResponse<TResult>
}

export function assertEnvironmentPairing(selector: string, expectedRevision?: number): void {
  const current = resolveEnvironment(pairingEnvironmentId(selector))
  if (
    expectedRevision !== undefined &&
    (current.pairingRevision ?? current.createdAt) !== expectedRevision
  ) {
    throw new RuntimeConnectionChangedBeforeSendError(
      'The paired Orca server changed while the request was in progress.'
    )
  }
}

type EnvironmentCallOptions = {
  signal?: AbortSignal
  onDispatched?: () => void
  responseTimeoutMs?: number
  chatImage?: boolean
}

type EnvironmentCallTail = [
  timeoutMs?: number,
  expectedEnvironmentPairingRevision?: number,
  expectedEnvironmentRuntimeId?: string,
  forceStatusProbe?: true,
  callOptions?: EnvironmentCallOptions
]

export async function callEnvironmentEnvelope<Method extends TypedReplyMethod>(
  selector: string,
  method: Method,
  ...rest: ParamsThen<RpcSendParams<Method>, EnvironmentCallTail>
): Promise<RuntimeRpcResponse<RpcResultByMethod[Method]>>
export async function callEnvironmentEnvelope<TResult = unknown, Method extends string = string>(
  selector: string,
  method: UntypedReplyMethod<Method, string>,
  params?: unknown,
  ...rest: EnvironmentCallTail
): Promise<RuntimeRpcResponse<TResult>>
export async function callEnvironmentEnvelope<TResult = unknown>(
  selector: string,
  method: string,
  params?: unknown,
  timeoutMs?: number,
  expectedEnvironmentPairingRevision?: number,
  expectedEnvironmentRuntimeId?: string,
  forceStatusProbe?: true,
  callOptions?: EnvironmentCallOptions
): Promise<RuntimeRpcResponse<TResult>> {
  const relayed = parseRelayedWslHostEnvironmentId(selector)
  const environment = resolveEnvironment(relayed ? relayed.pairedEnvironmentId : selector)
  const executionHost = relayed ? relayedWslExecutionHost(relayed) : undefined
  const assertPairing = () => assertEnvironmentPairing(selector, expectedEnvironmentPairingRevision)
  assertPairing()
  if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
    return manuallyDisconnectedResponse(environment, { requestSent: false })
  }
  const response = await runtimeCallQueuePool.enqueue(
    selector,
    method,
    () => {
      assertPairing()
      if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
        return Promise.resolve(manuallyDisconnectedResponse(environment, { requestSent: false }))
      }
      return callPinnedToRuntime(
        getClientForEnvironment(environment),
        method,
        params,
        timeoutMs,
        expectedEnvironmentRuntimeId,
        forceStatusProbe,
        executionHost ? { ...callOptions, executionHost } : callOptions
      )
    },
    0,
    callOptions?.signal,
    params,
    callOptions?.chatImage
  )
  if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
    return manuallyDisconnectedResponse(environment)
  }
  if (!relayed) {
    updateEnvironmentFromResponse(environment, response)
  }
  return response as RuntimeRpcResponse<TResult>
}

export async function callRuntimeResult<Method extends TypedReplyMethod>(
  method: Method,
  ...rest: ParamsThen<
    RpcSendParams<Method>,
    [timeoutMs?: number, responseTimeoutMs?: number, beforeSend?: () => void]
  >
): Promise<RpcResultByMethod[Method]>
export async function callRuntimeResult<TResult, Method extends string = string>(
  method: UntypedReplyMethod<Method, string>,
  params?: unknown,
  timeoutMs?: number,
  responseTimeoutMs?: number,
  beforeSend?: () => void
): Promise<TResult>
export async function callRuntimeResult<TResult>(
  method: string,
  params?: unknown,
  timeoutMs?: number,
  responseTimeoutMs?: number,
  beforeSend?: () => void
): Promise<TResult> {
  return unwrapRuntimeRpcResult(
    await callRuntimeEnvelope<TResult>(method, params, timeoutMs, responseTimeoutMs, beforeSend)
  )
}

type OwnedResult<TResult> = { result: TResult; hostId: ExecutionHostId; environmentId: string }

export async function callRuntimeResultWithOwner<Method extends TypedReplyMethod>(
  method: Method,
  ...rest: ParamsThen<RpcSendParams<Method>, [timeoutMs?: number]>
): Promise<OwnedResult<RpcResultByMethod[Method]>>
export async function callRuntimeResultWithOwner<TResult, Method extends string = string>(
  method: UntypedReplyMethod<Method, string>,
  params?: unknown,
  timeoutMs?: number
): Promise<OwnedResult<TResult>>
export async function callRuntimeResultWithOwner<TResult>(
  method: string,
  params?: unknown,
  timeoutMs?: number
): Promise<OwnedResult<TResult>> {
  const environmentId = requireActiveEnvironment().id
  const result = await callRuntimeResult<TResult>(method, params, timeoutMs)
  return { result, hostId: toRuntimeExecutionHostId(environmentId), environmentId }
}

export function withRuntimeRepoOwner(repo: Repo, hostId: ExecutionHostId): Repo {
  return { ...repo, executionHostId: hostId }
}

export function withRuntimeRepoMutationOwner(
  result: { repo: Repo } | { error: string },
  hostId: ExecutionHostId
): { repo: Repo } | { error: string } {
  return 'repo' in result ? { ...result, repo: withRuntimeRepoOwner(result.repo, hostId) } : result
}

export function withRuntimeWorktreeOwner<T extends Worktree>(
  worktree: T,
  hostId: ExecutionHostId
): T {
  const runtimeOwner = parseExecutionHostId(hostId)
  if (runtimeOwner?.kind !== 'runtime') {
    return worktree
  }
  return { ...worktree, runtimeOwnerEnvironmentId: runtimeOwner.environmentId }
}

export async function getRemoteRuntimeStatus(): Promise<RuntimeStatus> {
  return callRuntimeResult<Extract<RpcResultByMethod['status.get'], RuntimeStatus>>(
    'status.get',
    undefined,
    15_000
  )
}

export function pinnedWebSubscriptionOptions(
  selector: string,
  expectedRevision?: number,
  expectedRuntimeId?: string
): Pick<WebRuntimeSubscribeOptions, 'expectedEnvironmentRuntimeId' | 'beforeSend'> {
  return expectedRuntimeId === undefined
    ? {}
    : {
        expectedEnvironmentRuntimeId: expectedRuntimeId,
        beforeSend: () => {
          assertEnvironmentPairing(selector, expectedRevision)
          if (
            manuallyDisconnectedEnvironmentIds.has(
              resolveEnvironment(pairingEnvironmentId(selector)).id
            )
          ) {
            throw new Error('runtime_manually_disconnected')
          }
        }
      }
}

export const callWebRuntimeEnvironment: PreloadApi['runtimeEnvironments']['call'] = ({
  selector,
  method,
  params,
  timeoutMs,
  responseTimeoutMs,
  chatImage,
  expectedEnvironmentPairingRevision,
  expectedEnvironmentRuntimeId
}) =>
  callEnvironmentEnvelope(
    selector,
    method,
    params,
    timeoutMs,
    expectedEnvironmentPairingRevision,
    expectedEnvironmentRuntimeId,
    undefined,
    { responseTimeoutMs, chatImage }
  )

export const getWebRuntimeStatus: PreloadApi['runtimeEnvironments']['getStatus'] = ({
  selector,
  timeoutMs,
  observeOnly,
  force
}) =>
  observeOnly && parseRelayedWslHostEnvironmentId(selector) === null
    ? observeWebRuntimeStatus(selector, timeoutMs, force)
    : callEnvironmentEnvelope<Extract<RpcResultByMethod['status.get'], RuntimeStatus>>(
        selector,
        'status.get',
        undefined,
        timeoutMs,
        undefined,
        undefined,
        force
      )
