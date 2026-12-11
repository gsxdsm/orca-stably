// This Orca's approver key for orca-secretd: it signs every request the runtime opens and the owner's
// desktop clicks. Sealed by the OS keychain like other Orca keys, so a bot reading ~/.orca gets only
// ciphertext; the broker trusts it only after the owner enrols its public key with sudo.
import { createHash, createPrivateKey, generateKeyPair, sign, type KeyObject } from 'node:crypto'
import { promisify } from 'node:util'
import { createEncryptedApiKeyFileStore } from '../credentials/encrypted-api-key-file-store'

const store = createEncryptedApiKeyFileStore({
  fileName: 'secret-broker-host-key.enc',
  envelopePrefix: 'orca-secret-host-key:v1:',
  providerLabel: 'Secret access host key',
  logScope: 'secrets'
})

export type SecretHostKey = {
  keyId: string
  /** Raw Ed25519 public key, standard base64: what the owner enrols. */
  publicKey: string
  sign: (message: Uint8Array) => string
}

let loaded: Promise<SecretHostKey> | null = null

function hostKeyOf(privateKey: KeyObject): SecretHostKey {
  const jwk = privateKey.export({ format: 'jwk' })
  const publicKey = Buffer.from(String(jwk.x), 'base64url').toString('base64')
  const digest = createHash('sha256').update(publicKey).digest('hex').slice(0, 12)
  return {
    keyId: `host-${digest}`,
    publicKey,
    sign: (message) => sign(null, Buffer.from(message), privateKey).toString('base64')
  }
}

async function load(): Promise<SecretHostKey> {
  const saved = await store.read()
  if (saved) {
    return hostKeyOf(createPrivateKey(saved))
  }
  const { privateKey } = await promisify(generateKeyPair)('ed25519')
  await store.save(String(privateKey.export({ format: 'pem', type: 'pkcs8' })))
  return hostKeyOf(privateKey)
}

/** The key, made and sealed on first use. */
export function secretHostKey(): Promise<SecretHostKey> {
  loaded ??= load().catch((error: unknown) => {
    loaded = null
    throw error
  })
  return loaded
}
