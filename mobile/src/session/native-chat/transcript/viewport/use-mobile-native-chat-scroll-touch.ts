import { useEffect, type RefObject } from 'react'
import type { MobileNativeChatScrollNode } from './mobile-native-chat-reading-place'

type Listen = (type: string, listener: () => void, options: AddEventListenerOptions) => void
export type Scroller = MobileNativeChatScrollNode & {
  addEventListener: Listen
  removeEventListener: Listen
}
// RN 0.88 types these handles as native tags; on web they are the DOM nodes this list observes.
export function isScroller(node: unknown): node is Scroller {
  return typeof node === 'object' && node !== null && 'addEventListener' in node
}
export function domElementOf(node: unknown): Element | null {
  return typeof Element !== 'undefined' && node instanceof Element ? node : null
}

export function useMobileNativeChatScrollTouch(
  scroller: () => Scroller | null,
  touching: RefObject<boolean>,
  cancelAlign: () => void,
  hold: () => void
) {
  useEffect(() => {
    const s = scroller()
    if (!s) {
      return
    }
    // A release that hands over to a fling comes right after a scroll, which still counts.
    const down = () => {
      cancelAlign()
      touching.current = true
      hold()
    }
    const up = () => {
      touching.current = false
    }
    const options = { capture: true, passive: true }
    // Listen to both touch and pointer events because either can arrive first or be missing.
    const downs = ['touchstart', 'pointerdown']
    const ups = ['touchend', 'touchcancel', 'pointerup', 'pointercancel']
    downs.forEach((type) => s.addEventListener(type, down, options))
    ups.forEach((type) => s.addEventListener(type, up, options))
    return () => {
      downs.forEach((type) => s.removeEventListener(type, down, options))
      ups.forEach((type) => s.removeEventListener(type, up, options))
    }
  }, [cancelAlign, scroller, hold, touching])
}
