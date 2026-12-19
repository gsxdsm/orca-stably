import { useEffect, useRef } from 'react'
import { useBots } from '@/lib/bot-catalog'
import { isMainWindow } from '@/lib/workspace/ownership/window-ownership-client'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isBotHubLandingEnabled } from './bot-hub-landing'

/**
 * Opens the Bot & Task Hub once on initial main-window load when bots exist and the user
 * keeps "Default home" enabled (never hijacks navigation after the first landing).
 */
export function BotHubLandingEffect(): null {
  const persistedUIReady = useAppStoreKey('persistedUIReady')
  const activeView = useAppStoreKey('activeView')
  const activeModal = useAppStoreKey('activeModal')
  const bots = useBots()
  const settledRef = useRef(false)

  useEffect(() => {
    if (settledRef.current || !persistedUIReady) {
      return
    }
    if (!isMainWindow() || !isBotHubLandingEnabled()) {
      settledRef.current = true
      return
    }
    if (activeView !== 'terminal' || activeModal !== null) {
      settledRef.current = true
      return
    }
    if (bots.length === 0) {
      return
    }
    settledRef.current = true
    appStoreActions.openTaskPage({}, { recordTasksInteraction: false })
  }, [persistedUIReady, activeView, activeModal, bots.length])

  return null
}
