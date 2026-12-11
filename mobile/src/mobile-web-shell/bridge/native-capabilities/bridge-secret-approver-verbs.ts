import * as z from 'zod'

// The phone's secret approver key: made on the phone, readable only after Face ID (or the passcode),
// and used only to sign answers to Orca's 1Password requests. The page asks the shell to sign; the
// private key never reaches the page. An older shell refuses both verbs and the card says to update.
export const BRIDGE_SECRET_APPROVER_KEY_VERB = 'native.secrets.key'
export const BRIDGE_SECRET_APPROVER_SIGN_VERB = 'native.secrets.sign'

export const BRIDGE_SECRET_APPROVER_VERB_NAMES = [
  BRIDGE_SECRET_APPROVER_KEY_VERB,
  BRIDGE_SECRET_APPROVER_SIGN_VERB
] as const

export const secretApproverKeyParamsSchema = z.strictObject({})
export const secretApproverKeyResultSchema = z.strictObject({
  keyId: z.string().min(1).max(100),
  publicKey: z.string().min(1).max(100)
})

/** `message` is the exact text the broker verifies; the shell signs only secret decisions and admin
 *  actions, never anything else a page might hand it. */
export const secretApproverSignParamsSchema = z.strictObject({
  message: z.string().min(1).max(4000),
  reason: z.string().min(1).max(200)
})
export const secretApproverSignResultSchema = z.union([
  z.strictObject({ keyId: z.string().min(1).max(100), signature: z.string().min(1).max(200) }),
  z.strictObject({ cancelled: z.literal(true) })
])

export const BRIDGE_SECRET_APPROVER_VERB_SPECS = {
  [BRIDGE_SECRET_APPROVER_KEY_VERB]: {
    params: secretApproverKeyParamsSchema,
    result: secretApproverKeyResultSchema
  },
  [BRIDGE_SECRET_APPROVER_SIGN_VERB]: {
    params: secretApproverSignParamsSchema,
    result: secretApproverSignResultSchema
  }
}
