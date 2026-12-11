// `bots.secrets.*`: a bot's 1Password asks through orca-secretd, and the owner's answers.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const Id = (): z.ZodString => z.string().regex(/^[A-Za-z0-9_.:-]{1,200}$/)

/** A bot asks from its chat; Orca names the bot from its run's token, never from these params. */
export const SecretsAsk = lazyZodSchema(() =>
  z.object({
    botToken: z.string().min(1).max(500).optional(),
    callerSessionId: z.string().min(1).max(200),
    ref: z.string().trim().min(1).max(500),
    mode: z.enum(['inject', 'reveal']),
    envName: z.string().max(128).nullable(),
    argv: z.array(z.string().max(4000)).max(200),
    cwd: z.string().max(4000),
    why: z.string().trim().min(1).max(500),
    itemNumber: z.number().int().positive().nullable().optional(),
    waitSeconds: z.number().int().min(30).max(1800).optional()
  })
)

export const SecretsCaller = lazyZodSchema(() =>
  z.object({
    botToken: z.string().min(1).max(500).optional(),
    callerSessionId: z.string().min(1).max(200).optional()
  })
)

export const SecretsView = lazyZodSchema(() => z.object({ requestIds: z.array(Id()).max(200) }))

/** A phone's Face ID-gated signature over the decision; the desktop's click carries none. */
export const SecretsApproverSignature = lazyZodSchema(() =>
  z.object({
    keyId: Id(),
    signedAt: z.number().int(),
    signature: z.string().min(1).max(200)
  })
)

export const SecretsDecide = lazyZodSchema(() =>
  z.object({
    requestId: Id(),
    choice: z.enum(['once', 'chat', 'deny']),
    grantMinutes: z.number().int().min(1).max(240).nullable().optional(),
    pauseMinutes: z.number().int().min(1).max(1440).nullable().optional(),
    signed: SecretsApproverSignature.optional()
  })
)

export const SecretsRevoke = lazyZodSchema(() => z.object({ grantId: Id() }))
export const SecretsAudit = lazyZodSchema(() =>
  z.object({ limit: z.number().int().min(1).max(1000).optional() })
)
export const SecretsUnlock = lazyZodSchema(() =>
  z.object({ signed: SecretsApproverSignature.optional() }).nullish()
)
export const SecretsUnpause = lazyZodSchema(() =>
  z.object({ botId: Id(), signed: SecretsApproverSignature.optional() })
)
