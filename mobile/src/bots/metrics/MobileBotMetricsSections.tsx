import { Pressable, Text, View } from 'react-native'
import { BarChart3, Bot, ChevronRight, Clock, GitPullRequest, Server } from 'lucide-react-native'
import { intlLocaleFor } from '../../i18n/ui-intl-locale'
import { useMobileTranslation, useMobileUiLocale } from '../../i18n/use-mobile-translation'
import { formatHomeAgentTime, type HomeStatsSummary } from '../../stats/home-stats-total'
import { useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import { MobileBotAvatar } from '../avatars/MobileBotAvatar'
import type { MobileBotTarget } from '../tasks/all-mobile-bot-targets'
import type { BotMetricsBotRow, BotMetricsHostRow } from './bot-metrics-model'
import { mobileBotMetricsScreenStylesSheet } from './mobile-bot-metrics-screen-styles'

export function MetricsBotsLeaderboardCard(props: {
  rows: readonly BotMetricsBotRow[]
  activeBots: number
  totalBots: number
  showHost: boolean
  onSelectBot: (target: MobileBotTarget) => void
}) {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <Bot size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>{t('bots.metrics.byBot', 'Bots')}</Text>
        </View>
        <Text style={styles.cardMeta}>
          {t('bots.metrics.activeBotsRatio', '{{active}} / {{total}} active', {
            active: props.activeBots,
            total: props.totalBots
          })}
        </Text>
      </View>

      {props.rows.length === 0 ? (
        <Text style={styles.emptyInlineText}>
          {t('bots.metrics.noBots', 'No bots found on connected computers.')}
        </Text>
      ) : (
        <View>
          {props.rows.map((row, index) => (
            <BotMetricRow
              key={row.target.key}
              row={row}
              separated={index > 0}
              showHost={props.showHost}
              onPress={() => props.onSelectBot(row.target)}
            />
          ))}
        </View>
      )}
    </View>
  )
}

function BotMetricRow(props: {
  row: BotMetricsBotRow
  separated: boolean
  showHost: boolean
  onPress: () => void
}) {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { row } = props
  const { target, summary } = row

  return (
    <Pressable
      testID={`bot-metrics-row-${target.bot.id}`}
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.botRow,
        props.separated && styles.rowSeparated,
        pressed && styles.botRowPressed
      ]}
    >
      <View style={styles.botRowTop}>
        <MobileBotAvatar avatar={mobileBotAvatarSource(target.bot, target.hostKey)} size={28} />
        <View style={styles.botRowInfo}>
          <View style={styles.botNameLine}>
            <Text style={styles.botName} numberOfLines={1}>
              {target.bot.name}
            </Text>
            {props.showHost ? (
              <View style={styles.hostBadge}>
                <Text style={styles.hostBadgeText} numberOfLines={1}>
                  {target.hostName}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.botSubline} numberOfLines={1}>
            {t(
              'bots.metrics.botRowSummary',
              '{{open}} open · {{done}} done · {{workers}} workers',
              {
                open: summary.openItems,
                done: summary.doneItems,
                workers: summary.workers.total
              }
            )}
          </Text>
        </View>
        <View style={styles.botRowRight}>
          <Text style={styles.botTotalCount}>{summary.totalItems}</Text>
          <ChevronRight size={15} color={colors.textMuted} />
        </View>
      </View>

      <View style={styles.shareTrack}>
        <View
          style={[
            styles.shareFill,
            {
              width: `${summary.totalItems > 0 ? Math.max(4, Math.round(row.shareOfItems * 100)) : 0}%`,
              backgroundColor:
                summary.needsYouItems > 0
                  ? colors.agentQuestion
                  : summary.workingItems > 0
                    ? colors.agentWorking
                    : colors.accentBlue
            }
          ]}
        />
      </View>
    </Pressable>
  )
}

export function MetricsMachinesCard(props: { rows: readonly BotMetricsHostRow[] }) {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()

  if (props.rows.length <= 1) {
    return null
  }

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <Server size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>{t('bots.metrics.byMachine', 'Machines')}</Text>
        </View>
        <Text style={styles.cardMeta}>{props.rows.length}</Text>
      </View>
      {props.rows.map((hostRow, index) => (
        <View key={hostRow.hostKey} style={[styles.hostRow, index > 0 && styles.rowSeparated]}>
          <View style={styles.hostLeft}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: hostRow.online ? colors.agentDone : colors.textMuted }
              ]}
            />
            <Text style={styles.hostName} numberOfLines={1}>
              {hostRow.hostName}
            </Text>
          </View>
          <Text style={styles.hostMeta} numberOfLines={1}>
            {t('bots.metrics.hostMeta', '{{bots}} bots · {{open}} open · {{done}} done', {
              bots: hostRow.botCount,
              open: hostRow.openItems,
              done: hostRow.doneItems
            })}
          </Text>
        </View>
      ))}
    </View>
  )
}

export function MetricsOrcaTotalsCard(props: { stats: HomeStatsSummary }) {
  const styles = useThemedStyles(mobileBotMetricsScreenStylesSheet)
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const locale = intlLocaleFor(useMobileUiLocale())
  const { stats } = props

  return (
    <View style={styles.sectionCard}>
      <View style={styles.cardTitleRow}>
        <View style={styles.cardTitleLeft}>
          <BarChart3 size={15} color={colors.textSecondary} />
          <Text style={styles.cardTitle}>
            {t('bots.metrics.orcaTotals', 'Orca lifetime stats')}
          </Text>
        </View>
      </View>
      <View style={styles.orcaStatsRow}>
        <View style={styles.orcaStatCell}>
          <Bot size={13} color={colors.textMuted} />
          <Text style={styles.orcaStatValue} numberOfLines={1}>
            {stats.totalAgentsSpawned.toLocaleString(locale)}
          </Text>
          <Text style={styles.orcaStatLabel} numberOfLines={1}>
            {t('home.stats.agentsSpawned', 'Agents')}
          </Text>
        </View>
        <View style={[styles.orcaStatCell, styles.orcaStatDivided]}>
          <Clock size={13} color={colors.textMuted} />
          <Text style={styles.orcaStatValue} numberOfLines={1}>
            {formatHomeAgentTime(stats.totalAgentTimeMs, t)}
          </Text>
          <Text style={styles.orcaStatLabel} numberOfLines={1}>
            {t('home.stats.agentTime', 'Time')}
          </Text>
        </View>
        <View style={[styles.orcaStatCell, styles.orcaStatDivided]}>
          <GitPullRequest size={13} color={colors.textMuted} />
          <Text style={styles.orcaStatValue} numberOfLines={1}>
            {stats.totalPRsCreated.toLocaleString(locale)}
          </Text>
          <Text style={styles.orcaStatLabel} numberOfLines={1}>
            {t('home.stats.prsCreated', 'PRs')}
          </Text>
        </View>
      </View>
    </View>
  )
}
