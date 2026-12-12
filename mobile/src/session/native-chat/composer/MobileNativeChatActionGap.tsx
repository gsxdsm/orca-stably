import { ComposerUsageSlot } from '../../../composer-usage/ComposerUsageMeter'
import { MobileNativeChatWidthToggle } from './MobileNativeChatWidthToggle'
import type { ChatWidthToggle } from './use-chat-bottom-fit'

/** The action row's flexible middle (usage meter) and the Duo width toggle that closes it. */
export function MobileNativeChatActionGap({
  collapsed = false,
  agent,
  toggle
}: {
  collapsed?: boolean
  agent: string | null
  toggle: ChatWidthToggle | null
}): React.JSX.Element | null {
  if (collapsed) {
    return null
  }
  return (
    <>
      {collapsed ? null : <ComposerUsageSlot agent={agent} />}
      {toggle ? <MobileNativeChatWidthToggle {...toggle} /> : null}
    </>
  )
}
