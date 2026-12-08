import { usePageBackClaim } from '../transport/connection/client-context.web'
import type { PageBackHold } from '../mobile-web-shell/bridge/page-lifecycle/page-back-consumers'
import type { BackClaim } from './use-back-claim'
import type { InteractiveBackSwipe } from './back-swipe'

// Claim shell Back on empty/nonempty stack edges; RN Web cannot intercept it. Older shells keep native pop behavior.
export function useBackClaim(
  claim: BackClaim,
  placementOrSwipe?: PageBackHold['placement'] | (() => InteractiveBackSwipe | null) | null
): void {
  const placement: PageBackHold['placement'] =
    typeof placementOrSwipe === 'string' ? placementOrSwipe : 'top'
  const beginBackSwipe = typeof placementOrSwipe === 'function' ? placementOrSwipe : null
  usePageBackClaim(
    claim
      ? Object.assign(claim, {
          beginBackSwipe: (edge: boolean) => {
            if (beginBackSwipe) {
              return beginBackSwipe()
            }
            return edge
              ? {
                  update: () => {},
                  finish: (commit: boolean) => {
                    if (commit) {
                      claim()
                    }
                  },
                  cancel: () => {}
                }
              : null
          }
        })
      : null,
    placement
  )
}
