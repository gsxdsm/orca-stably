import { useMemo } from 'react'
import { useNativeVerbs } from '../../mobile-web-shell/bridge/native-capabilities/use-native-verbs'
import type { SecretApprover } from './secret-approver'

export function useSecretApprover(): SecretApprover {
  const verbs = useNativeVerbs()
  return useMemo(
    () => ({
      available: verbs.canApproveSecrets,
      key: () => verbs.secretApproverKey(),
      sign: async (message, reason) => {
        const signed = await verbs.signSecretAnswer(message, reason)
        return 'cancelled' in signed ? null : signed
      }
    }),
    [verbs]
  )
}
