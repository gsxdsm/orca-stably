import { useRouter } from 'expo-router'
import { ChevronRight, ListTodo } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { CountBadge } from '../../components/feedback/CountBadge'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { layout, radii, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

export type MobileBotTasksEntryBannerProps = {
  count: number
  onPress?: () => void
}

/** Direct entry into the multi-machine Bot Tasks hub from the Bots tab. */
export function MobileBotTasksEntryBanner({
  count,
  onPress
}: MobileBotTasksEntryBannerProps): React.JSX.Element {
  const router = useRouter()
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const title = t('bots.tasks.title', 'Bot Tasks')
  const accessibilityLabel = count > 0 ? `${title}, ${count}` : title
  const handlePress = onPress ?? (() => router.push('/bot-tasks'))

  return (
    <View style={styles.wrap}>
      <Pressable
        testID="home-bots-tasks-hub-entry"
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={t(
          'bots.tasks.entryHint',
          'Opens the Bot Tasks hub across all connected computers'
        )}
        onPress={handlePress}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        <View style={styles.iconTile}>
          <ListTodo size={16} color={colors.accentBlue} />
        </View>
        <View style={styles.textColumn}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {t('bots.tasks.entrySub', 'Tasks & needs-you across all bots')}
          </Text>
        </View>
        <CountBadge count={count} />
        <ChevronRight size={16} color={colors.textMuted} />
      </Pressable>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  wrap: {
    paddingHorizontal: layout.screenInset,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle
  },
  cardPressed: {
    backgroundColor: colors.translucentFill
  },
  iconTile: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
    gap: 1
  },
  title: {
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '600',
    color: colors.textPrimary
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary
  }
}))
