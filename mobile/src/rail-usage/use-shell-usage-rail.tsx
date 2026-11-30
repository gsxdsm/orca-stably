import { useCallback, useMemo, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import type { AccountsSnapshot } from '../accounts/accounts-snapshot'
import { useSideRailContent, useSideRailStrip } from '../layout/side-rail'
import type { BridgeSideStripFree } from '../mobile-web-shell/bridge/page-geometry/bridge-side-strip-cover'
import { RailBotItemsSheet } from './RailBotItemsSheet'
import type { RailBotsSource } from './rail-bot-targets'
import { HostRailUsageStack, RailUsageStack } from './RailUsageStack'
import { RailUsageSpan } from './RailUsageSpan'
import { useHostRailBotsSource } from './use-host-rail-bots'

/**
 * Fills the Duo side rail with the host's usage rings while the window has a rail: across all of it
 * (`whole`), within one span of it in window points, or not at all (null).
 */
export function useShellUsageRail(
  hostId: string,
  room: 'whole' | BridgeSideStripFree | null
): void {
  const hasJumpButtons = room !== null && room !== 'whole' && room.hasJumpButtons === true
  const hasStrip = useSideRailStrip() !== null
  const top = room === null || room === 'whole' ? null : room.top
  const bottom = room === null || room === 'whole' ? null : room.bottom
  const shown = room !== null && hasStrip
  const [itemsOpen, setItemsOpen] = useState(false)
  const closeItems = useCallback(() => setItemsOpen(false), [])
  useFocusEffect(useCallback(() => closeItems, [closeItems]))
  const bots = useHostRailBotsSource(shown || itemsOpen ? hostId : null)
  const itemsControl = useMemo(
    () => ({ visible: itemsOpen, show: () => setItemsOpen(true) }),
    [itemsOpen]
  )
  const node = useMemo(() => {
    if (!shown) {
      return null
    }
    const stack = <HostRailUsageStack hostId={hostId} bots={bots} itemsControl={itemsControl} />
    return top === null || bottom === null ? (
      stack
    ) : (
      <RailUsageSpan span={{ top, bottom, hasJumpButtons }}>{stack}</RailUsageSpan>
    )
  }, [shown, hostId, top, bottom, hasJumpButtons, bots, itemsControl])
  const sheet = useMemo(
    () =>
      bots ? <RailBotItemsSheet visible={itemsOpen} onClose={closeItems} bots={bots} /> : null,
    [bots, itemsOpen, closeItems]
  )
  useSideRailContent(node, sheet)
}

/** Fills the rail with `snapshot`'s usage rings while this screen is focused; for list screens that leave the rail free. */
export function useFocusedUsageRail(
  snapshot: AccountsSnapshot | null,
  bots: RailBotsSource | null = null
): void {
  const hasStrip = useSideRailStrip() !== null
  // Focus rather than mount: the stack keeps this screen mounted under whatever is pushed over it.
  const [focused, setFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, [])
  )
  const node = useMemo(
    () =>
      focused && hasStrip && snapshot !== null ? (
        <RailUsageStack snapshot={snapshot} bots={bots} />
      ) : null,
    [focused, hasStrip, snapshot, bots]
  )
  useSideRailContent(node)
}
