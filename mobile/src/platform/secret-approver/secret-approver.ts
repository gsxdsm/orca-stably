import { useMemo } from 'react'

// The phone's Face ID approver key, which signs its answers to secret requests. Native here; the
// page's sibling asks the shell, which an older app lacks (available false).
export type SecretApprover = {
  available: boolean
  key: () => Promise<{ keyId: string; publicKey: string }>
  /** Null when the owner cancelled Face ID. */
  sign: (message: string, reason: string) => Promise<{ keyId: string; signature: string } | null>
}

export function useSecretApprover(): SecretApprover {
  return useMemo(
    () => ({
      available: true,
      key: async () => {
        const { secretApproverKey } = await import('./native-secret-approver')
        return await secretApproverKey()
      },
      sign: async (message, reason) => {
        const { signSecretAnswer } = await import('./native-secret-approver')
        const signed = await signSecretAnswer({ message, reason })
        return 'cancelled' in signed ? null : signed
      }
    }),
    []
  )
}
