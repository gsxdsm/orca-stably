// The phone's approver key for Orca's 1Password requests. The private key sits in the Keychain behind
// Face ID (or the device passcode), so signing an answer always asks; the public key and its id sit
// beside it unguarded, so the card can show which key to enrol without a prompt.
import * as SecureStore from 'expo-secure-store'
import nacl from 'tweetnacl'
import {
  secretApproverParamsSchema,
  type secretApproverKeyResultSchema,
  type secretApproverSignResultSchema
} from '../../mobile-web-shell/bridge/native-capabilities/bridge-secret-approver-verbs'
import { decodeBase64Bytes, encodeBase64Bytes } from '../../transport/encryption/base64-byte-codec'
import type * as z from 'zod'

const SECRET_KEY = 'orca.secret-approver.secret.v1'
const PUBLIC_KEY = 'orca.secret-approver.public.v1'
const SIGNABLE = ['orca-secret-decision/v1\n', 'orca-secret-admin/v1\n']

const GUARDED: SecureStore.SecureStoreOptions = {
  requireAuthentication: true,
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY
}
const PLAIN: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
}

type KeyResult = z.infer<typeof secretApproverKeyResultSchema>
type SignResult = z.infer<typeof secretApproverSignResultSchema>

function keyIdOf(publicKey: Uint8Array): string {
  const digest = nacl.hash(publicKey)
  let hex = ''
  for (const byte of digest.subarray(0, 6)) {
    hex += byte.toString(16).padStart(2, '0')
  }
  return `phone-${hex}`
}

export async function secretApproverKey(): Promise<KeyResult> {
  const saved = await SecureStore.getItemAsync(PUBLIC_KEY, PLAIN)
  if (saved) {
    return { keyId: keyIdOf(decodeBase64Bytes(saved)), publicKey: saved }
  }
  const pair = nacl.sign.keyPair()
  await SecureStore.setItemAsync(SECRET_KEY, encodeBase64Bytes(pair.secretKey), GUARDED)
  const publicKey = encodeBase64Bytes(pair.publicKey)
  await SecureStore.setItemAsync(PUBLIC_KEY, publicKey, PLAIN)
  return { keyId: keyIdOf(pair.publicKey), publicKey }
}

export async function serveSecretApproverVerb(params: unknown): Promise<KeyResult | SignResult> {
  const parsed = secretApproverParamsSchema.parse(params)
  return parsed.action === 'key'
    ? secretApproverKey()
    : signSecretAnswer(parsed.message, parsed.reason)
}

export async function signSecretAnswer(message: string, reason: string): Promise<SignResult> {
  if (!SIGNABLE.some((prefix) => message.startsWith(prefix))) {
    throw new Error('This key signs only answers to secret requests.')
  }
  const { keyId } = await secretApproverKey()
  let secret: string | null
  try {
    // Reading the guarded item is what asks for Face ID.
    secret = await SecureStore.getItemAsync(SECRET_KEY, {
      ...GUARDED,
      authenticationPrompt: reason
    })
  } catch {
    return { cancelled: true }
  }
  if (!secret) {
    return { cancelled: true }
  }
  const signature = nacl.sign.detached(new TextEncoder().encode(message), decodeBase64Bytes(secret))
  return { keyId, signature: encodeBase64Bytes(signature) }
}
