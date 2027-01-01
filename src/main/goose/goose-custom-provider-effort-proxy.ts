import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { Readable } from 'node:stream'
import type { AddressInfo } from 'node:net'
import {
  loadGooseCustomProviderConfig,
  loadGooseCustomProviderModelLabels,
  mapGooseEffortToReasoningEffort,
  type GooseProxyEffort
} from './goose-custom-provider-config'
import type { GooseModelRouteLabel } from './goose-model-labels'
import {
  wrapGooseAcpConnection,
  type GooseEffortState,
  type GooseWrappableConnection
} from './goose-custom-provider-options'
import { createGoosePathRootOverlay } from './goose-path-root-overlay'

export { wrapGooseAcpConnection }

const STRIP_REQUEST_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'transfer-encoding',
  'keep-alive'
])
const STRIP_RESPONSE_HEADERS = new Set(['content-length', 'transfer-encoding', 'connection'])

export type GooseEffortProxyHandle = GooseEffortState & {
  readonly baseUrl: string
  readonly envOverlay: Readonly<Record<string, string>>
  readonly close: () => Promise<void>
}

export async function startGooseEffortProxyServer(input: {
  upstreamUrl: string
  reasoningModels: ReadonlySet<string>
  initialEffort?: GooseProxyEffort
}): Promise<
  GooseEffortState & {
    baseUrl: string
    close: () => Promise<void>
  }
> {
  const upstream = new URL(input.upstreamUrl)
  let currentEffort: GooseProxyEffort | undefined = input.initialEffort

  const server: Server = createServer((req, res) => {
    void forwardProxyRequest(req, res, upstream, input.reasoningModels, currentEffort).catch(
      (error: unknown) => {
        if (!res.headersSent) {
          res.statusCode = 502
          res.setHeader('content-type', 'application/json')
          res.end(
            JSON.stringify({
              error: {
                message: `Goose effort proxy upstream error: ${error instanceof Error ? error.message : String(error)}`
              }
            })
          )
        } else {
          res.end()
        }
      }
    )
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })

  const address = server.address() as AddressInfo
  return {
    baseUrl: `http://127.0.0.1:${address.port}${upstream.pathname}`,
    setEffort: (effort) => {
      currentEffort = effort
    },
    getEffort: () => currentEffort,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
      })
  }
}

async function readRequestBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  return Buffer.concat(chunks)
}

export function injectReasoningEffortIntoPayload(
  rawBody: Buffer,
  reasoningModels: ReadonlySet<string>,
  effort: GooseProxyEffort | undefined
): Buffer {
  const mapped = effort ? mapGooseEffortToReasoningEffort(effort) : undefined
  if (!mapped || rawBody.length === 0) {
    return rawBody
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody.toString('utf8'))
  } catch {
    return rawBody
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return rawBody
  }
  const payload = parsed as Record<string, unknown>
  const model = typeof payload.model === 'string' ? payload.model : ''
  if (!model || !reasoningModels.has(model) || payload.reasoning_effort !== undefined) {
    return rawBody
  }
  return Buffer.from(JSON.stringify({ ...payload, reasoning_effort: mapped }), 'utf8')
}

async function forwardProxyRequest(
  req: IncomingMessage,
  res: ServerResponse,
  upstream: URL,
  reasoningModels: ReadonlySet<string>,
  effort: GooseProxyEffort | undefined
): Promise<void> {
  const targetUrl = new URL(req.url || upstream.pathname, upstream.origin)
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined || STRIP_REQUEST_HEADERS.has(key.toLowerCase())) {
      continue
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item)
      }
    } else {
      headers.set(key, value)
    }
  }

  const method = (req.method ?? 'POST').toUpperCase()
  const rawBody = method !== 'GET' && method !== 'HEAD' ? await readRequestBody(req) : undefined
  const body =
    rawBody && headers.get('content-type')?.toLowerCase().includes('application/json')
      ? injectReasoningEffortIntoPayload(rawBody, reasoningModels, effort)
      : rawBody

  const abortController = new AbortController()
  req.once('close', () => {
    if (!req.complete) {
      abortController.abort()
    }
  })

  const upstreamResponse = await fetch(targetUrl, {
    method,
    headers,
    body: body ? new Uint8Array(body) : undefined,
    signal: abortController.signal
  })

  res.statusCode = upstreamResponse.status
  upstreamResponse.headers.forEach((value, key) => {
    if (!STRIP_RESPONSE_HEADERS.has(key.toLowerCase())) {
      res.setHeader(key, value)
    }
  })

  if (!upstreamResponse.body) {
    res.end()
    return
  }

  const nodeStream = Readable.fromWeb(
    upstreamResponse.body as Parameters<typeof Readable.fromWeb>[0]
  )
  await new Promise<void>((resolve, reject) => {
    nodeStream.on('error', reject)
    res.on('error', reject)
    res.on('finish', resolve)
    nodeStream.pipe(res)
  })
}

export async function prepareGooseCustomProviderConnection(input: {
  env: Readonly<Record<string, string>>
  mode: 'chat' | 'listing'
  homePath?: string
  routeLabels?: readonly GooseModelRouteLabel[]
}): Promise<{
  envOverlay?: Readonly<Record<string, string>>
  wrapConnection: <C extends object>(connection: C) => C
  close?: () => Promise<void>
} | null> {
  const homePath = input.homePath ?? homedir()
  const provider = await loadGooseCustomProviderConfig(input.env, homePath)
  const customProviderModels = await loadGooseCustomProviderModelLabels(
    input.env,
    homePath,
    provider
  )
  const routeLabels = input.routeLabels ?? []
  if (
    !provider?.hasReasoningModels &&
    !provider?.hasModelLabels &&
    customProviderModels.size === 0 &&
    routeLabels.length === 0
  ) {
    return null
  }

  let proxy: GooseEffortProxyHandle | undefined
  if (
    input.mode === 'chat' &&
    provider?.hasReasoningModels &&
    provider.isOpenAiCompatible &&
    /^https?:\/\//i.test(provider.baseUrl)
  ) {
    const reasoningModels = new Set(
      [...provider.modelsByName.values()].filter((m) => m.reasoning).map((m) => m.name)
    )
    const server = await startGooseEffortProxyServer({
      upstreamUrl: provider.baseUrl,
      reasoningModels,
      initialEffort: provider.defaultEffort
    })
    try {
      const overlayRoot = await createGoosePathRootOverlay({
        env: input.env,
        homePath,
        provider,
        proxyBaseUrl: server.baseUrl
      })
      proxy = {
        baseUrl: server.baseUrl,
        envOverlay: { GOOSE_PATH_ROOT: overlayRoot },
        setEffort: server.setEffort,
        getEffort: server.getEffort,
        close: async () => {
          await server.close().catch(() => undefined)
          await rm(overlayRoot, { recursive: true, force: true }).catch(() => undefined)
        }
      }
    } catch (error) {
      await server.close().catch(() => undefined)
      throw error
    }
  }

  return {
    ...(proxy ? { envOverlay: proxy.envOverlay } : {}),
    wrapConnection: <C extends object>(connection: C): C =>
      wrapGooseAcpConnection(connection as unknown as GooseWrappableConnection, provider, proxy, {
        routeLabels,
        customProviderModels
      }) as unknown as C,
    ...(proxy ? { close: proxy.close } : {})
  }
}
