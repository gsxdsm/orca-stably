import { describe, expect, it } from 'vitest'
import { duoRailFreeBand } from '../layout/duo-status-row'
import { getSideRailStrip } from '../layout/side-rail-strip'
import { railRingStackFit } from './rail-ring-stack-fit'

const base = {
  count: 5,
  room: 366,
  ring: 41,
  minRing: 31,
  overhang: 5,
  gap: 12,
  minGap: 6,
  paddingTop: 12,
  paddingBottom: 16,
  itemsSlack: 3,
  hasItems: true,
  hasJumpButtons: true,
  overflowHeight: 24,
  tightenTop: true
}

describe('railRingStackFit', () => {
  it.each([
    { windowWidth: 466, windowHeight: 678, statusHeight: 174, composerTop: 600 },
    { windowWidth: 951, windowHeight: 669, statusHeight: 124, composerTop: 550 }
  ])(
    'fits five rings and Items with either jump control configuration at $windowWidth pt',
    (viewport) => {
      const { windowWidth, windowHeight, statusHeight, composerTop } = viewport
      const geometry = {
        windowWidth,
        windowHeight,
        insets: { top: 0, right: 84, bottom: 34, left: 0 },
        occlusions: [{ x: windowWidth - 84, y: 0, width: 84, height: statusHeight }]
      }
      const strip = getSideRailStrip(geometry)!
      const diameters = [0, 1, 2].map((visibleJumpButtons) => {
        const band = duoRailFreeBand({
          ...geometry,
          strip,
          composerTop,
          backShown: true,
          visibleJumpButtons
        })!
        const room =
          Math.min(band.bottom, windowHeight - strip.bottom) - Math.max(band.top, strip.top)
        const fit = railRingStackFit({ ...base, room, hasJumpButtons: visibleJumpButtons > 0 })
        expect(fit.visibleCount).toBe(5)
        expect(fit.showItems).toBe(true)
        expect(fit.showOverflow).toBe(false)
        const scale = fit.diameter / 41
        const footprint = fit.paddingTop + (6 * 41 + 5 * 5 + 3) * scale + 5 * fit.clearGap
        expect(footprint).toBeLessThanOrEqual(room)
        return fit.diameter
      })
      expect(diameters[0]).toBe(41)
      expect(diameters[1]).toBeLessThan(diameters[0])
      expect(diameters[2]).toBeLessThan(diameters[1])
      expect(diameters[2]).toBeGreaterThanOrEqual(31)
    }
  )

  it('keeps the rings full size without arrows when a short chat band needs tighter gaps', () => {
    const fit = railRingStackFit({ ...base, room: 320, hasJumpButtons: false })
    expect(fit).toMatchObject({
      diameter: 41,
      visibleCount: 5,
      showItems: true,
      showOverflow: false
    })
    expect(fit.paddingTop + 274 + 5 * fit.clearGap).toBeLessThanOrEqual(320)
  })

  it('uses overflow at full size when a short no-arrow band cannot fit all providers', () => {
    const fit = railRingStackFit({ ...base, room: 295, hasJumpButtons: false })
    expect(fit).toMatchObject({
      diameter: 41,
      visibleCount: 4,
      showItems: true,
      showOverflow: true
    })
  })

  it('keeps the status column clearance and fits on either side of a provider overflow boundary', () => {
    const fit = railRingStackFit({ ...base, count: 7, room: 262, tightenTop: false })
    expect(fit).toMatchObject({
      diameter: 31,
      visibleCount: 4,
      showItems: true,
      showOverflow: true,
      paddingTop: 12
    })
    const scale = 31 / 41
    const footprint = 12 + (5 * 41 + 4 * 5 + 3) * scale + 5 * fit.clearGap + 24
    expect(footprint).toBeLessThanOrEqual(262)
    expect(footprint + 31 + 5 * scale + 6).toBeGreaterThan(262)
  })

  it('retains access to every provider when only the overflow button fits', () => {
    const fit = railRingStackFit({ ...base, room: 30 })
    expect(fit).toMatchObject({ visibleCount: 0, showItems: false, showOverflow: true })
    expect(fit.paddingTop + 24).toBeLessThanOrEqual(30)
    expect(railRingStackFit({ ...base, room: 23 }).showOverflow).toBe(false)
  })
})
