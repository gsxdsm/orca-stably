export const PULL_DOWN_MENU_WIDTH = 252
const ANCHOR_GAP = 6
const EDGE_INSET = 8

type Box = { x: number; y: number; width: number; height: number }
type SideInsets = { top: number; right: number; bottom: number; left: number }

export type PullDownMenuPlacement = {
  left: number
  width: number
  maxHeight: number
  /** Which corner it grows from: under the button, or above it when the button sits low. */
  origin: 'top' | 'bottom'
} & ({ top: number } | { bottom: number })

/**
 * Where the menu sits inside the layer it is drawn in. `anchor` is relative to that layer, so a
 * stale window size or an offset layer cannot push it off-screen; it stays inside the safe area.
 * Right-aligned to the button (or centred under a title).
 */
export function placePullDownMenu(args: {
  anchor: Box
  layer: { width: number; height: number }
  insets: SideInsets
  align?: 'end' | 'center'
}): PullDownMenuPlacement {
  const { anchor, layer, insets, align = 'end' } = args
  const minLeft = insets.left + EDGE_INSET
  const maxRight = layer.width - insets.right - EDGE_INSET
  const width = Math.max(0, Math.min(PULL_DOWN_MENU_WIDTH, maxRight - minLeft))
  const preferredLeft =
    align === 'center' ? anchor.x + (anchor.width - width) / 2 : anchor.x + anchor.width - width
  const left = Math.max(minLeft, Math.min(preferredLeft, maxRight - width))
  // Long menus scroll instead of running off a short (landscape) screen.
  if (anchor.y + anchor.height / 2 > layer.height / 2) {
    const bottom = layer.height - anchor.y + ANCHOR_GAP
    return {
      left,
      width,
      bottom,
      maxHeight: Math.max(0, layer.height - bottom - insets.top - EDGE_INSET),
      origin: 'bottom'
    }
  }
  const top = anchor.y + anchor.height + ANCHOR_GAP
  return {
    left,
    width,
    top,
    maxHeight: Math.max(0, layer.height - top - insets.bottom - EDGE_INSET),
    origin: 'top'
  }
}
