import * as z from 'zod'

// The phone's secret approver key: made on the phone, readable only after Face ID (or the passcode),
// and used only to sign answers to Orca's 1Password requests. The page asks the shell to sign; the
// private key never reaches the page. An older shell refuses the verb and the card says to update.
// One verb, not two: the session route's grants are capped at 16 and every one counts.
export const BRIDGE_SECRET_APPROVER_VERB = 'native.secrets.approver'

export const BRIDGE_SECRET_APPROVER_VERB_NAMES = [BRIDGE_SECRET_APPROVER_VERB] as const

export const secretApproverKeyResultSchema = z.strictObject({
  keyId: z.string().min(1).max(100),
  publicKey: z.string().min(1).max(100)
})

/** `message` is the exact text the broker verifies; the shell signs only secret decisions and admin
 *  actions, never anything else a page might hand it. */
export const secretApproverSignParamsSchema = z.strictObject({
  action: z.literal('sign'),
  message: z.string().min(1).max(4000),
  reason: z.string().min(1).max(200)
})
export const secretApproverSignResultSchema = z.union([
  z.strictObject({ keyId: z.string().min(1).max(100), signature: z.string().min(1).max(200) }),
  z.strictObject({ cancelled: z.literal(true) })
])

export const secretApproverParamsSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('key') }),
  secretApproverSignParamsSchema
])

export const BRIDGE_SECRET_APPROVER_VERB_SPECS = {
  [BRIDGE_SECRET_APPROVER_VERB]: {
    params: secretApproverParamsSchema,
    result: z.union([secretApproverKeyResultSchema, secretApproverSignResultSchema])
  }
}
