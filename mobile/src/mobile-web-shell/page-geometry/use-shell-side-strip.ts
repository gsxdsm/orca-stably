import { useCallback, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { useClaimSideRelease } from '../../layout/released-side-inset'
import { useSideRailStrip } from '../../layout/side-rail'
import { useRailRingsDuringChats } from '../../rail-usage/rail-rings-during-chats-preference'
import { pageSideStripRoom } from '../../rail-usage/side-strip-holder'
import { useShellUsageRail } from '../../rail-usage/use-shell-usage-rail'
import { BRIDGE_TERMINAL_KEY_RAIL_GRANT } from '../bridge/native-capabilities/bridge-terminal-key'
import type { BridgeSideStripFree } from '../bridge/page-geometry/bridge-side-strip-cover'
import { useDocumentReportEpoch } from '../session/use-shell-document-facts'

export function useShellSideStrip({
  documentLoaded,
  hostId,
  keyRailClaimed,
  overlay,
  ownsHostArea,
  readySessionId,
  routeGrants
}: {
  documentLoaded: Parameters<typeof useDocumentReportEpoch>[0]
  hostId: string
  keyRailClaimed: boolean
  overlay: boolean
  ownsHostArea: boolean
  readySessionId: string | null
  routeGrants: readonly string[]
}) {
  // The session page lays its chat across the status column, so this screen gives up its padding while focused.
  const [shellFocused, setShellFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      setShellFocused(true)
      return () => setShellFocused(false)
    }, [])
  )
  const strip = useSideRailStrip()
  useClaimSideRelease(
    shellFocused &&
      strip !== null &&
      !overlay &&
      routeGrants.includes(BRIDGE_TERMINAL_KEY_RAIL_GRANT)
  )
  // What this document last reported about itself; a restarted document starts unknown.
  const reportEpoch = useDocumentReportEpoch(documentLoaded)
  const [pageLocation, setPageLocation] = useState<{
    sessionId: string
    epoch: number
    href: string
  } | null>(null)
  const [pageCover, setPageCover] = useState<{
    sessionId: string
    epoch: number
    covered: boolean
    free: BridgeSideStripFree | null
  } | null>(null)
  const currentCover =
    pageCover?.sessionId === readySessionId && pageCover.epoch === reportEpoch ? pageCover : null
  const stripRoom = pageSideStripRoom({
    ownsHostArea,
    routeGrants,
    covered: currentCover?.covered ?? null,
    free: currentCover?.free ?? null,
    location:
      pageLocation?.sessionId === readySessionId && pageLocation.epoch === reportEpoch
        ? pageLocation.href
        : null,
    keyRailClaimed
  })
  // A chat that leaves part of the column empty shares it with the rings only when the user wants them there.
  const ringsDuringChats = useRailRingsDuringChats()
  useShellUsageRail(
    hostId,
    shellFocused && !overlay && readySessionId !== null
      ? stripRoom.kind === 'whole'
        ? 'whole'
        : stripRoom.kind === 'span' && ringsDuringChats
          ? stripRoom
          : null
      : null
  )
  function recordRailPageLocation(href: string): void {
    if (readySessionId !== null) {
      setPageLocation({ sessionId: readySessionId, epoch: reportEpoch, href })
    }
  }
  function reportSideStripCover(covered: boolean, free: BridgeSideStripFree | null): void {
    if (readySessionId !== null) {
      setPageCover({ sessionId: readySessionId, epoch: reportEpoch, covered, free })
    }
  }
  return { recordRailPageLocation, reportSideStripCover }
}
