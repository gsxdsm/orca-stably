// Where values come from: 1Password through `op` with the service-account token, or a fake vault file
// for tests and demos. Only the broker runs these.
import { runProcess } from '@orca/process-host'
import { readFileSync } from 'node:fs'
import { parseSecretRef } from '../../shared/secrets/secret-limits'
import type { SecretRefEntry } from '../../shared/secrets/secret-broker-protocol'
import { SecretBrokerRefusal, type SecretBackend } from './secret-broker-store'

const REFS_CACHE_MS = 5 * 60 * 1000

export function opBackend(options: {
  opPath: string
  tokenFile: string
  vault: string
  home: string
}): SecretBackend {
  const run = async (args: string[]): Promise<string> => {
    // Read per call, so a rotated token needs no restart; never kept or logged.
    let token: string
    try {
      token = readFileSync(options.tokenFile, 'utf8').trim()
    } catch {
      throw new SecretBrokerRefusal('no-token', 'The service-account token is missing.')
    }
    const result = await runProcess({
      program: options.opPath,
      args,
      env: { OP_SERVICE_ACCOUNT_TOKEN: token, HOME: options.home, PATH: '/usr/bin:/bin' },
      timeoutMs: 60_000
    })
    if (result.code === 0) {
      return result.stdout
    }
    const text = result.stderr
    if (/rate limit|too many requests/i.test(text)) {
      throw new SecretBrokerRefusal('rate-limited', '1Password rate limit; retry later.')
    }
    if (/unauthorized|invalid token|token.*(revoked|expired)/i.test(text)) {
      throw new SecretBrokerRefusal('token-rejected', '1Password rejected the token.')
    }
    if (/isn't an item|not found|no item/i.test(text)) {
      throw new SecretBrokerRefusal('not-found', 'No such item or field in the vault.')
    }
    throw new SecretBrokerRefusal('op-failed', '1Password could not read it.')
  }
  let cached: { at: number; refs: SecretRefEntry[] } | null = null
  return {
    kind: 'op',
    read: (ref) => run(['read', '--no-newline', ref]),
    refs: async () => {
      if (cached && Date.now() - cached.at < REFS_CACHE_MS) {
        return cached.refs
      }
      const items = jsonArray(
        await run(['item', 'list', '--vault', options.vault, '--format', 'json'])
      )
      const refs: SecretRefEntry[] = []
      for (const item of items) {
        const id = textOf(item, 'id')
        const title = textOf(item, 'title')
        if (!id || !title) {
          continue
        }
        const full: unknown = JSON.parse(
          await run(['item', 'get', id, '--vault', options.vault, '--format', 'json'])
        )
        const fields = isRecord(full) && Array.isArray(full.fields) ? full.fields : []
        refs.push({
          vault: options.vault,
          item: title,
          // Names only; the values op returns alongside are dropped here.
          fields: fields.flatMap((field: unknown) => {
            const label = textOf(field, 'label')
            return label && isRecord(field) && field.value ? [label] : []
          })
        })
      }
      cached = { at: Date.now(), refs }
      return refs
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function textOf(value: unknown, key: string): string | null {
  const field = isRecord(value) ? value[key] : undefined
  return typeof field === 'string' && field ? field : null
}

function jsonArray(text: string): unknown[] {
  const parsed: unknown = JSON.parse(text)
  return Array.isArray(parsed) ? parsed : []
}

type FakeItem = { title: string; fields: Record<string, string> }

/** A vault in a JSON file: `{ "items": [{ "title": "npm publish", "fields": { "token": "…" } }] }`. */
export function fakeBackend(options: { itemsFile: string; vault: string }): SecretBackend {
  const load = (): FakeItem[] => {
    const parsed: unknown = JSON.parse(readFileSync(options.itemsFile, 'utf8'))
    const items = isRecord(parsed) && Array.isArray(parsed.items) ? parsed.items : []
    return items.flatMap((item: unknown) => {
      const title = textOf(item, 'title')
      const fields = isRecord(item) && isRecord(item.fields) ? item.fields : null
      if (!title || !fields) {
        return []
      }
      const strings: Record<string, string> = {}
      for (const [name, value] of Object.entries(fields)) {
        if (typeof value === 'string') {
          strings[name] = value
        }
      }
      return [{ title, fields: strings }]
    })
  }
  return {
    kind: 'fake',
    read: async (ref) => {
      const parsed = parseSecretRef(ref)
      const value = parsed
        ? load().find((item) => item.title === parsed.item)?.fields[parsed.field]
        : undefined
      if (value === undefined) {
        throw new SecretBrokerRefusal('not-found', 'No such item or field in the vault.')
      }
      return value
    },
    refs: async () =>
      load().map((item) => ({
        vault: options.vault,
        item: item.title,
        fields: Object.keys(item.fields)
      }))
  }
}
