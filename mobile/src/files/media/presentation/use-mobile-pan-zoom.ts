import type React from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  type PanZoomInsets,
  type PanZoomPoint,
  type PanZoomSize,
  type PanZoomView,
  containPanZoomView,
  getFittedPanZoomView,
  getPanZoomFitScale,
  getPanZoomViewOffset,
  panView,
  zoomViewAt
} from '../../../../../src/shared/document-preview/pan-zoom-view'
import {
  beginImageViewerSwipe,
  imageViewerReleaseVelocity,
  moveImageViewerSwipe,
  type ImageViewerSwipe
} from '../../../components/image-viewer-swipe'
import { useBackClaim } from '../../../navigation/use-back-claim'

const DOUBLE_TAP_MS = 300
const TAP_SLOP_PX = 10
const DOUBLE_TAP_ZOOM = 2.5
const SWIPE_COMMIT_PX = 56
// Past the last image the drag still follows the finger, but only this far.
const SWIPE_END_RESISTANCE = 0.3

export type MobilePanZoomInsets = PanZoomInsets & { topCornerWidth?: number }

type Geometry = {
  content: PanZoomSize
  viewport: PanZoomSize
  fitScale: number
  insets?: PanZoomInsets
}
type Pinch = { mid: PanZoomPoint; distance: number }
type Tap = { at: number; point: PanZoomPoint }
// `sideways` is null until the drag leaves tap slop and picks an axis.
type Swipe = { start: PanZoomPoint; sideways: boolean | null }

/** In a set of images: what a sideways swipe at fit steps to. Null at that end. */
export type MobilePanZoomSwipe = { onPrevious: (() => void) | null; onNext: (() => void) | null }

/** A fitted image can follow the finger in any direction. Zoomed pans and pinches never report one. */
export type MobilePanZoomDismiss = {
  onMove: (translationX: number, translationY: number) => void
  onRelease: (
    translationX: number,
    translationY: number,
    velocityX: number,
    velocityY: number
  ) => void
  onCancel: () => void
  /** Fitted Back closes the viewer. While this is set, the claim also blocks the iOS edge swipe. */
  onBack: () => void
}

export type MobilePanZoom = {
  setCanvas: (canvas: HTMLDivElement | null) => void
  handlers: Pick<
    React.HTMLAttributes<HTMLDivElement>,
    'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
  >
  /** Rendered pixels per content unit; 1 is actual size. */
  scale: number
  offset: PanZoomPoint | null
}

// Rotation can leave a panned view past the new edges, and insets move the fitted one, so contain against the current geometry.
function containedView(view: PanZoomView | null, g: Geometry): PanZoomView {
  return containPanZoomView(view ?? getFittedPanZoomView(g.content), g)
}

function pinchOf(points: PanZoomPoint[]): Pinch {
  const [a, b] = points
  return {
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
}

/** One pointer stream handles pinch, pan, double-tap and gallery swipes, including in Android WebView. */
export function useMobilePanZoom(
  content: PanZoomSize | null,
  upscale: boolean,
  insets?: MobilePanZoomInsets,
  dismiss?: MobilePanZoomDismiss | null,
  swipe?: MobilePanZoomSwipe | null
): MobilePanZoom {
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null)
  const [viewport, setViewport] = useState<PanZoomSize | null>(null)
  // null is the fitted view, so it follows the screen through rotation.
  const [manualView, setManualView] = useState<PanZoomView | null>(null)
  const pointers = useRef(new Map<number, PanZoomPoint>())
  const pinch = useRef<Pinch | null>(null)
  const tap = useRef<{ start: PanZoomPoint; moved: boolean } | null>(null)
  const lastTap = useRef<Tap | null>(null)
  const swiping = useRef<Swipe | null>(null)
  const [swipeX, setSwipeX] = useState(0)
  // Why a ref: callers pass fresh closures every render, and a step must not rebuild the handlers.
  const galleryRef = useRef(swipe)
  useLayoutEffect(() => {
    galleryRef.current = swipe
  }, [swipe])
  // Keep the latest gesture view available between pointer events before React renders it.
  const manualViewRef = useRef<PanZoomView | null>(null)
  const dismissRef = useRef(dismiss)
  dismissRef.current = dismiss ?? null
  const swipeRef = useRef<ImageViewerSwipe | null>(null)
  const updateView = (next: PanZoomView | null): void => {
    manualViewRef.current = next
    setManualView(next)
  }

  const [viewContent, setViewContent] = useState(content)
  if (viewContent?.width !== content?.width || viewContent?.height !== content?.height) {
    setViewContent(content)
    updateView(null)
  }

  useEffect(() => {
    if (!canvas) {
      return
    }
    // observe() delivers the initial size, so no synchronous measure is needed.
    const observer = new ResizeObserver(() =>
      setViewport({ width: canvas.clientWidth, height: canvas.clientHeight })
    )
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [canvas])

  const geometry = useMemo<Geometry | null>(() => {
    if (!content || !viewport) {
      return null
    }
    let fitScale = getPanZoomFitScale(content, viewport, undefined, upscale)
    if (insets?.topCornerWidth) {
      // A narrow image can extend between the controls. Wider images must fit below them.
      const gap = viewport.width - insets.left - insets.right - 2 * insets.topCornerWidth
      const below = getPanZoomFitScale(content, viewport, 0, upscale, insets)
      fitScale = Math.min(fitScale, Math.max(below, gap / content.width))
    }
    return { content, viewport, fitScale, insets }
  }, [content, viewport, upscale, insets])
  const view = geometry ? containedView(manualView, geometry) : null

  // A dismissable viewer claims Back the whole time it is open, so the iOS edge swipe cannot pop the
  // screen out from under a sideways drag. Zoomed Back still returns to fit before that claim closes it.
  useBackClaim(
    dismiss
      ? () => {
          if ((manualViewRef.current?.zoom ?? 1) !== 1) {
            updateView(null)
            return true
          }
          dismissRef.current?.onBack()
          return true
        }
      : manualView && manualView.zoom !== 1
        ? () => {
            updateView(null)
            return true
          }
        : null
  )

  // A pinch can shrink past fit. Only zoomed-in images need the horizontal drag to pan.
  const swipeable = Boolean(swipe) && (manualView?.zoom ?? 1) <= 1

  const handlers = useMemo<MobilePanZoom['handlers']>(() => {
    const local = (event: React.PointerEvent<HTMLDivElement>): PanZoomPoint => {
      const rect = event.currentTarget.getBoundingClientRect()
      return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }
    const zoomAt = (from: PanZoomView, nextZoom: number, anchor: PanZoomPoint, g: Geometry) =>
      zoomViewAt({ ...g, view: from, nextZoom, anchor, contain: true })
    const toggleZoom = (point: PanZoomPoint, g: Geometry): void => {
      const current = manualViewRef.current
      // A drag at fit leaves a view at zoom 1; that still counts as fitted, so zoom in from where it sits.
      if (current && current.zoom !== 1) {
        updateView(null)
        return
      }
      // Prefer actual size when it is a real step up from fit; otherwise a fixed magnification.
      const actual = 1 / g.fitScale
      updateView(
        zoomAt(containedView(current, g), actual > 1.5 ? actual : DOUBLE_TAP_ZOOM, point, g)
      )
    }
    const endPointer = (event: React.PointerEvent<HTMLDivElement>): void => {
      pointers.current.delete(event.pointerId)
      pinch.current = pointers.current.size === 2 ? pinchOf([...pointers.current.values()]) : null
      const swiped = swiping.current
      if (swiped && pointers.current.size === 0) {
        swiping.current = null
        if (swiped.sideways) {
          setSwipeX(0)
          const dx = local(event).x - swiped.start.x
          if (event.type === 'pointerup' && Math.abs(dx) >= SWIPE_COMMIT_PX) {
            const step = dx < 0 ? galleryRef.current?.onNext : galleryRef.current?.onPrevious
            step?.()
          }
        }
      }
      const gesture = swipeRef.current
      // A sideways gallery step owns the release. Any other tracked drag dismisses.
      if (
        gesture?.phase === 'tracking' &&
        pointers.current.size === 0 &&
        swiped?.sideways !== true
      ) {
        swipeRef.current = null
        tap.current = null
        if (event.type === 'pointercancel') {
          dismissRef.current?.onCancel()
        } else {
          const velocity = imageViewerReleaseVelocity(gesture, event.timeStamp)
          dismissRef.current?.onRelease(
            gesture.translationX,
            gesture.translationY,
            velocity.x,
            velocity.y
          )
        }
        return
      }
      if (pointers.current.size === 0) {
        swipeRef.current = null
      }
      if (event.type !== 'pointerup' || pointers.current.size > 0 || !tap.current) {
        return
      }
      const { start, moved } = tap.current
      tap.current = null
      if (moved || !geometry) {
        return
      }
      const now = event.timeStamp
      const previous = lastTap.current
      if (
        previous &&
        now - previous.at < DOUBLE_TAP_MS &&
        Math.hypot(start.x - previous.point.x, start.y - previous.point.y) < TAP_SLOP_PX * 3
      ) {
        lastTap.current = null
        toggleZoom(start, geometry)
        return
      }
      lastTap.current = { at: now, point: start }
    }
    return {
      onPointerDown: (event) => {
        // An image that has not loaded has no geometry, yet must still let the reader swipe away.
        if (!geometry && !swipeable && !dismissRef.current) {
          return
        }
        event.currentTarget.setPointerCapture(event.pointerId)
        const point = local(event)
        pointers.current.set(event.pointerId, point)
        tap.current = pointers.current.size === 1 ? { start: point, moved: false } : null
        pinch.current = pointers.current.size === 2 ? pinchOf([...pointers.current.values()]) : null
        // A second finger turns the gesture into a pinch for good.
        swiping.current =
          swipeable && pointers.current.size === 1 ? { start: point, sideways: null } : null
        setSwipeX(0)
        if (!dismissRef.current) {
          swipeRef.current = null
          return
        }
        if (pointers.current.size >= 2) {
          if (swipeRef.current?.phase === 'tracking') {
            dismissRef.current.onCancel()
          }
          swipeRef.current = swipeRef.current
            ? { ...swipeRef.current, phase: 'pinch', translationY: 0, velocityY: 0 }
            : null
          return
        }
        swipeRef.current = beginImageViewerSwipe(
          point,
          event.timeStamp,
          (manualViewRef.current?.zoom ?? 1) === 1
        )
      },
      onPointerMove: (event) => {
        const last = pointers.current.get(event.pointerId)
        if (!last) {
          return
        }
        const point = local(event)
        pointers.current.set(event.pointerId, point)
        if (
          tap.current &&
          Math.hypot(point.x - tap.current.start.x, point.y - tap.current.start.y) > TAP_SLOP_PX
        ) {
          tap.current.moved = true
        }
        const drag = swiping.current
        if (drag && drag.sideways === null) {
          const dx = point.x - drag.start.x
          const dy = point.y - drag.start.y
          if (Math.hypot(dx, dy) > TAP_SLOP_PX) {
            drag.sideways = Math.abs(dx) > Math.abs(dy)
          }
        }
        // Sideways in a set steps to the next image. Every other fitted drag dismisses.
        if (swipeRef.current && dismissRef.current && drag?.sideways !== true) {
          const before = swipeRef.current.phase
          const next = moveImageViewerSwipe(
            swipeRef.current,
            point,
            event.timeStamp,
            pointers.current.size
          )
          swipeRef.current = next
          if (before === 'tracking' && next.phase !== 'tracking') {
            dismissRef.current.onCancel()
          }
          if (next.phase === 'tracking') {
            dismissRef.current.onMove(next.translationX, next.translationY)
            return
          }
        }
        const previousPinch = pinch.current
        if (previousPinch && pointers.current.size === 2 && geometry) {
          const next = pinchOf([...pointers.current.values()])
          pinch.current = next
          const from = containedView(manualViewRef.current, geometry)
          // Zoom by the spread and carry the content under the old midpoint to the new one.
          updateView(
            zoomViewAt({
              ...geometry,
              view: from,
              nextZoom: from.zoom * (next.distance / previousPinch.distance),
              anchor: previousPinch.mid,
              target: next.mid,
              contain: true
            })
          )
          return
        }
        if (pointers.current.size !== 1) {
          return
        }
        if (drag) {
          const dx = point.x - drag.start.x
          const dy = point.y - drag.start.y
          if (drag.sideways === null && Math.hypot(dx, dy) > TAP_SLOP_PX) {
            drag.sideways = Math.abs(dx) > Math.abs(dy)
          }
          if (drag.sideways) {
            setSwipeX(dx)
            return
          }
        }
        if (!geometry) {
          return
        }
        const delta = { x: point.x - last.x, y: point.y - last.y }
        const from = containedView(manualViewRef.current, geometry)
        updateView(
          panView(
            from,
            delta,
            geometry.fitScale * from.zoom,
            geometry.content,
            geometry.viewport,
            geometry.insets
          )
        )
      },
      onPointerUp: endPointer,
      onPointerCancel: endPointer
    }
  }, [geometry, swipeable])

  const scale = geometry && view ? geometry.fitScale * view.zoom : 0
  const offset = geometry && view ? getPanZoomViewOffset(view, geometry.viewport, scale) : null
  const hasNeighbor = Boolean(swipeX < 0 ? swipe?.onNext : swipe?.onPrevious)
  return {
    setCanvas,
    handlers,
    scale,
    offset: offset && {
      x: offset.x + (hasNeighbor ? swipeX : swipeX * SWIPE_END_RESISTANCE),
      y: offset.y
    }
  }
}
