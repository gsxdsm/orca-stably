import { createContext, useContext, useEffect } from 'react'

/** A side inset left unpadded so one screen can lay itself out across it, e.g. the iPhone Duo's status column. */
export type ReleasedSideInset = { side: 'left' | 'right'; width: number }

export const ReleasedSideInsetContext = createContext<ReleasedSideInset | null>(null)

/** The side inset this screen must pad for itself, or null when `SideSafeArea` already did. */
export function useReleasedSideInset(): ReleasedSideInset | null {
  return useContext(ReleasedSideInsetContext)
}

export function useReleasedSideFramePadding(
  insets: { left: number; right: number },
  spanReleasedSide: boolean
): { paddingLeft: number; paddingRight: number } {
  const spanned = useReleasedSideInset()?.side
  const side = spanReleasedSide ? spanned : undefined
  return {
    paddingLeft: side === 'left' ? 0 : insets.left,
    paddingRight: side === 'right' ? 0 : insets.right
  }
}

/** Lets a focused screen ask the enclosing `SideSafeArea` to leave the strip side unpadded. */
export const SideReleaseClaimContext = createContext<((claimed: boolean) => () => void) | null>(
  null
)

export function useClaimSideRelease(active: boolean): void {
  const claim = useContext(SideReleaseClaimContext)
  useEffect(() => (claim && active ? claim(true) : undefined), [claim, active])
}

/**
 * Resolves the released side inset for a `SideSafeArea`, preserving an outer wrapper's released
 * strip whenever this nested wrapper does not apply its own inset on that side (e.g. `StackSideArea`
 * inside `_layout.web.tsx`'s `SideSafeArea` on unfolded Duo).
 */
export function resolveReleasedSideInset(args: {
  inset: boolean
  side: 'left' | 'right' | null
  insets: { left: number; right: number }
  parentReleased: ReleasedSideInset | null
}): ReleasedSideInset | null {
  const { inset, side, insets, parentReleased } = args
  if (inset && side !== null && insets[side] > 0) {
    return { side, width: insets[side] }
  }
  if (parentReleased !== null && (!inset || insets[parentReleased.side] === 0)) {
    return parentReleased
  }
  return null
}
