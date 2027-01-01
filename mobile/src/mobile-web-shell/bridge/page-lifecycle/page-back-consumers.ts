import type { InteractiveBackSwipe } from '../../../navigation/back-swipe'
import { listenForPageBackSwipe } from '../../../navigation/page-back-swipe.web'
import { hostOs } from '../../../platform/host-os.web'

export type PageBackConsumer = (() => boolean) & {
  beginBackSwipe?: (edge: boolean) => InteractiveBackSwipe | null
}

// One LIFO stack per page client matches native BackHandler false-fallthrough. Publish shell claim changes only on empty/nonempty edges so stacked sheets cannot flicker native key registration.
// A screen pop sits below its own guards. A page layout's pop sits below every screen's guards.
export type PageBackHold = Readonly<{
  scope: string | null
  placement: 'top' | 'screen-guard' | 'default-pop'
}>

type PageBackConsumers = {
  readonly claim: (consumer: PageBackConsumer, hold?: PageBackHold) => () => void
  readonly press: () => void
  // Same walk as press, without the shell's unclaimed handoff. A page control reports that itself.
  readonly dispatch: () => boolean
  // True when a press on the screen `scope` would only pop the page's stack: no sheet, leave guard or bare claim above it.
  readonly popsStack: (scope: string | null) => boolean
  // Reassert held state after init because ready clears the shell claim; when unheld, its false state is already established and needs no extra frame.
  readonly reassert: () => void
  readonly clear: () => void
}

export function createPageBackConsumers(args: {
  // Publish empty/nonempty edges and held reassertions, not each consumer’s lifetime.
  publishClaim: (claimed: boolean) => void
  // Return an unhandled press to native navigation; a sheet may have closed after claiming it.
  onUnclaimed: () => void
}): PageBackConsumers {
  const held: { consumer: PageBackConsumer; hold: PageBackHold | null }[] = []
  let stopSwipe: (() => void) | null = null

  function publish(before: number): void {
    if (held.length === 0) {
      stopSwipe?.()
      stopSwipe = null
    } else if (stopSwipe === null && typeof document !== 'undefined' && hostOs() === 'ios') {
      stopSwipe = listenForPageBackSwipe(
        document,
        (edge) => held.at(-1)?.consumer.beginBackSwipe?.(edge) ?? null
      )
    }
    if ((before === 0) !== (held.length === 0)) {
      args.publishClaim(held.length > 0)
    }
  }

  // Walk a copy so a handler disposing itself cannot skip the consumer beneath it.
  function taken(): boolean {
    return held.toReversed().some((entry) => entry.consumer())
  }

  return {
    claim: (consumer, hold) => {
      const entry = { consumer, hold: hold ?? null }
      stopSwipe?.()
      stopSwipe = null
      const before = held.length
      // A late draft guard belongs below open sheets but above default navigation.
      const guard =
        hold && hold.placement !== 'top'
          ? held.findIndex(
              (other) =>
                other.hold?.placement !== 'default-pop' &&
                (hold.placement === 'default-pop' || other.hold?.placement !== 'screen-guard') &&
                (hold.scope === null ||
                  other.hold?.scope === hold.scope ||
                  other.hold?.scope === null)
            )
          : -1
      held.splice(guard === -1 ? held.length : guard, 0, entry)
      publish(before)
      return () => {
        const at = held.indexOf(entry)
        if (at === -1) {
          return
        }
        stopSwipe?.()
        stopSwipe = null
        const heldBefore = held.length
        held.splice(at, 1)
        publish(heldBefore)
      }
    },
    press: () => {
      if (!taken()) {
        args.onUnclaimed()
      }
    },
    dispatch: () => taken(),
    // A screen under it lets the press fall through, however late it claimed.
    popsStack: (scope) =>
      held
        .toReversed()
        .find((entry) => (entry.hold?.scope ?? null) === null || entry.hold?.scope === scope)?.hold
        ?.placement === 'default-pop',
    reassert: () => {
      if (held.length > 0) {
        args.publishClaim(true)
      }
    },
    clear: () => {
      const before = held.length
      held.length = 0
      publish(before)
    }
  }
}
