import { useRouter } from 'expo-router'

export function useOpenBotMetrics(): (
  botId: string,
  hostKey: string,
  onBeforeOpen?: () => void
) => void {
  const router = useRouter()
  return (botId, hostKey, onBeforeOpen) => {
    onBeforeOpen?.()
    router.push({ pathname: '/bot-metrics', params: { botId, hostKey } })
  }
}
