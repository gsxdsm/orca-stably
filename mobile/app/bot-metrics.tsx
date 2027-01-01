import { Stack } from 'expo-router'
import { MobileBotMetricsScreen } from '../src/bots/metrics/MobileBotMetricsScreen'

export default function BotMetricsRoute(): React.JSX.Element {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MobileBotMetricsScreen />
    </>
  )
}
