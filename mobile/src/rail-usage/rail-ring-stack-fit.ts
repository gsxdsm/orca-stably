export type RailRingStackFit = {
  diameter: number
  paddingTop: number
  clearGap: number
  visibleCount: number
  showItems: boolean
  showOverflow: boolean
}

/** Fit Items and provider rings above the jump controls, preserving provider order. */
export function railRingStackFit({
  count,
  room,
  ring,
  minRing,
  overhang,
  gap,
  minGap,
  paddingTop,
  paddingBottom,
  itemsSlack,
  hasItems,
  hasJumpButtons,
  overflowHeight,
  tightenTop
}: {
  count: number
  room: number
  ring: number
  minRing: number
  overhang: number
  gap: number
  minGap: number
  paddingTop: number
  paddingBottom: number
  itemsSlack: number
  hasItems: boolean
  hasJumpButtons: boolean
  overflowHeight: number
  tightenTop: boolean
}): RailRingStackFit {
  const minimum = hasJumpButtons ? minRing : ring
  const minScale = minimum / ring
  const ringUnit = ring + overhang
  const itemsUnit = ring + itemsSlack
  const units = count * ringUnit + (hasItems ? itemsUnit : 0)
  const gapCount = Math.max(0, count + Number(hasItems) - 1)
  const fixedTop = tightenTop ? 0 : paddingTop
  const scalableTop = tightenTop ? paddingTop : 0
  const scale = Math.min(
    1,
    (room - fixedTop) / (scalableTop + units + gapCount * gap + paddingBottom)
  )
  if (scale >= minScale) {
    return {
      diameter: ring * scale,
      paddingTop: fixedTop + scalableTop * scale,
      clearGap: gap * scale,
      visibleCount: count,
      showItems: hasItems,
      showOverflow: false
    }
  }

  const top = tightenTop ? Math.min(paddingTop, minGap) : paddingTop
  const available = room - top
  if (units * minScale + gapCount * minGap <= available) {
    const clearGap = Math.min(
      gap * minScale,
      (available - units * minScale) / Math.max(1, gapCount)
    )
    return {
      diameter: minimum,
      paddingTop: top,
      clearGap,
      visibleCount: count,
      showItems: hasItems,
      showOverflow: false
    }
  }

  const showOverflow = count > 0 && available >= overflowHeight
  const remaining = available - (showOverflow ? overflowHeight : 0)
  const showItems = hasItems && remaining >= itemsUnit * minScale + (showOverflow ? minGap : 0)
  const withItems = remaining - (showItems ? itemsUnit * minScale + minGap : 0)
  const visibleCount = showOverflow
    ? Math.max(0, Math.min(count - 1, Math.floor(withItems / (ringUnit * minScale + minGap))))
    : 0
  return {
    diameter: minimum,
    paddingTop: top,
    clearGap: minGap,
    visibleCount,
    showItems,
    showOverflow
  }
}
