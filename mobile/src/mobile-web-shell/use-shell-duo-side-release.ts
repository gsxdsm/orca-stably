import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { useClaimSideRelease } from '../layout/released-side-inset'
import { useSideRailStrip } from '../layout/side-rail'

/** The session page lays out across the Duo status column while its shell is focused. */
export function useShellDuoSideRelease(active: boolean): void {
  const [focused, setFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, [])
  )
  const strip = useSideRailStrip()
  useClaimSideRelease(active && focused && strip !== null)
}
