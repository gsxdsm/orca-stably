import { useRouter } from 'expo-router'
import { BarChart3, ChevronRight } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { intlLocaleFor } from '../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../i18n/use-mobile-translation'
import { formatHomeAgentTime, type HomeStatsSummary } from '../stats/home-stats-total'
import { spacing } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { homeListStylesSheet } from './home-list-styles'
import { MobileHomeSectionHeading } from './MobileHomeSectionHeading'

/** "Your stats": totals across every paired desktop that has answered, in one row of three, plus a Bot Metrics entry. */
export function MobileHomeStats(props: { stats: HomeStatsSummary; first: boolean }) {
  const t = useMobileTranslation()
  const router = useRouter()
  const colors = useMobileColors()
  const homeListStyles = useThemedStyles(homeListStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const locale = intlLocaleFor(useMobileUiLocale())
  const cells = [
    {
      key: 'agents',
      value: props.stats.totalAgentsSpawned.toLocaleString(locale),
      label: t('home.stats.agentsSpawned', 'Agents spawned')
    },
    {
      key: 'time',
      value: formatHomeAgentTime(props.stats.totalAgentTimeMs, t),
      label: t('home.stats.agentTime', 'Agent time')
    },
    {
      key: 'prs',
      value: props.stats.totalPRsCreated.toLocaleString(locale),
      label: t('home.stats.prsCreated', 'PRs created')
    }
  ]
  return (
    <>
      <MobileHomeSectionHeading title={t('home.stats.heading', 'Your stats')} first={props.first} />
      <View style={homeListStyles.group}>
        <View style={styles.row}>
          {cells.map((cell, index) => (
            <View
              key={cell.key}
              accessible
              accessibilityLabel={`${cell.label}, ${cell.value}`}
              style={[styles.cell, index > 0 && styles.divided]}
            >
              <Text style={styles.value} numberOfLines={1}>
                {cell.value}
              </Text>
              <Text style={styles.label} numberOfLines={2}>
                {cell.label}
              </Text>
            </View>
          ))}
        </View>
        <Pressable
          testID="home-stats-bot-metrics-row"
          accessibilityRole="button"
          accessibilityLabel={t('bots.metrics.title', 'Bot Metrics')}
          accessibilityHint={t(
            'bots.metrics.entryHint',
            'Opens bot tasks, worker runs, and activity metrics'
          )}
          onPress={() => router.push('/bot-metrics')}
          style={({ pressed }) => [styles.metricsRow, pressed && styles.metricsRowPressed]}
        >
          <View style={styles.metricsIconTile}>
            <BarChart3 size={15} color={colors.accentBlue} />
          </View>
          <View style={styles.metricsText}>
            <Text style={styles.metricsTitle} numberOfLines={1}>
              {t('bots.metrics.title', 'Bot Metrics')}
            </Text>
            <Text style={styles.metricsSub} numberOfLines={1}>
              {t('bots.metrics.entrySub', 'Cache hit rate, tokens & activity across bots')}
            </Text>
          </View>
          <ChevronRight size={16} color={colors.textMuted} />
        </Pressable>
      </View>
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  row: { flexDirection: 'row' },
  cell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
    paddingTop: 13,
    paddingBottom: 12,
    paddingHorizontal: spacing.sm
  },
  divided: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.separator },
  value: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums']
  },
  label: { fontSize: 13, lineHeight: 17, color: colors.textSecondary, textAlign: 'center' },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.separator
  },
  metricsRowPressed: {
    backgroundColor: colors.translucentFill
  },
  metricsIconTile: {
    width: 28,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised
  },
  metricsText: {
    flex: 1,
    minWidth: 0,
    gap: 1
  },
  metricsTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: colors.textPrimary
  },
  metricsSub: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary
  }
}))
