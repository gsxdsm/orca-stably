import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  History,
  MessageSquare,
  Plus,
  Send,
  X
} from 'lucide-react-native'
import {
  formatBeadPriorityCode,
  formatBeadRelativeTime
} from '../../../src/shared/beads/beads-display'
import type { BeadDetail } from '../../../src/shared/beads/beads-types'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { pressedStyle } from '../theme/mobile-theme'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { beadDetailSectionsStylesSheet } from './bead-detail-styles'
import { beadStatusLabel } from './beads-labels'
import { beadsCommonStylesSheet } from './beads-styles'

type DetailSectionsProps = {
  bead: BeadDetail
  mutating: boolean
  onSelectBead: (beadId: string) => void
  onAddComment: (text: string) => Promise<void>
  onAddBlocker: (dependsOnId: string) => Promise<void>
  onRemoveBlocker: (dependsOnId: string) => Promise<void>
}

export function MobileBeadDetailSections({
  bead,
  mutating,
  onSelectBead,
  onAddComment,
  onAddBlocker,
  onRemoveBlocker
}: DetailSectionsProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(beadDetailSectionsStylesSheet)
  const common = useThemedStyles(beadsCommonStylesSheet)

  const [addingBlocker, setAddingBlocker] = useState(false)
  const [blockerInput, setBlockerInput] = useState('')
  const [commentText, setCommentText] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)

  const blockedBy = bead.dependencies.filter((dep) => dep.dependencyType === 'blocks')
  const blocks = bead.dependents.filter((dep) => dep.dependencyType === 'blocks')
  const children = bead.dependents.filter((dep) => dep.dependencyType === 'parent-child')
  const history = bead.history ?? []

  const handleSubmitBlocker = async () => {
    const trimmed = blockerInput.trim()
    if (!trimmed) {
      return
    }
    await onAddBlocker(trimmed)
    setBlockerInput('')
    setAddingBlocker(false)
  }

  const handleSubmitComment = async () => {
    const trimmed = commentText.trim()
    if (!trimmed) {
      return
    }
    await onAddComment(trimmed)
    setCommentText('')
  }

  return (
    <>
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeadingLeft}>
            <GitBranch size={15} color={colors.textSecondary} />
            <Text style={styles.sectionTitle}>
              {t('beads.detail.dependenciesTitle', 'Dependencies')}
            </Text>
          </View>
          <Pressable
            onPress={() => setAddingBlocker((prev) => !prev)}
            disabled={mutating}
            style={({ pressed }) => [styles.inlineAction, pressed && pressedStyle]}
          >
            <Plus size={14} color={colors.accentBlue} />
            <Text style={styles.inlineActionText}>
              {t('beads.detail.addBlocker', 'Add blocker')}
            </Text>
          </Pressable>
        </View>

        {addingBlocker ? (
          <View style={styles.blockerForm}>
            <TextInput
              value={blockerInput}
              onChangeText={setBlockerInput}
              placeholder={t('beads.detail.blockerPlaceholder', 'Blocker bead ID (e.g. orca-123)')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[common.textInput, styles.blockerInput]}
              onSubmitEditing={() => void handleSubmitBlocker()}
            />
            <Pressable
              onPress={() => void handleSubmitBlocker()}
              disabled={mutating || blockerInput.trim().length === 0}
              style={({ pressed }) => [
                styles.addBtn,
                pressed && pressedStyle,
                (mutating || blockerInput.trim().length === 0) && styles.disabled
              ]}
            >
              <Text style={styles.addBtnText}>{t('beads.actions.add', 'Add')}</Text>
            </Pressable>
          </View>
        ) : null}

        {bead.parent ? (
          <View style={styles.depGroup}>
            <Text style={styles.depGroupLabel}>
              {t('beads.detail.parentEpic', 'Parent / Epic')}
            </Text>
            <Pressable
              onPress={() => onSelectBead(bead.parent!)}
              style={({ pressed }) => [styles.depRow, pressed && pressedStyle]}
            >
              <Text style={common.monoId}>{bead.parent}</Text>
              <ChevronRight size={15} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        {blockedBy.length > 0 ? (
          <View style={styles.depGroup}>
            <Text style={styles.depGroupLabel}>
              {t('beads.detail.blockedByCount', 'Blocked by ({{count}})', {
                count: blockedBy.length
              })}
            </Text>
            {blockedBy.map((dep) => (
              <View key={dep.id} style={styles.depRow}>
                <Pressable
                  onPress={() => onSelectBead(dep.id)}
                  style={({ pressed }) => [styles.depMain, pressed && pressedStyle]}
                >
                  <Text style={common.monoId}>{dep.id}</Text>
                  <Text style={styles.depTitle} numberOfLines={1}>
                    {dep.title}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void onRemoveBlocker(dep.id)}
                  disabled={mutating}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    'beads.detail.removeBlockerAccessibilityLabel',
                    'Remove blocker {{id}}',
                    { id: dep.id }
                  )}
                  style={({ pressed }) => [styles.removeBtn, pressed && pressedStyle]}
                >
                  <X size={14} color={colors.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {blocks.length > 0 ? (
          <View style={styles.depGroup}>
            <Text style={styles.depGroupLabel}>
              {t('beads.detail.blocksCount', 'Blocks ({{count}})', { count: blocks.length })}
            </Text>
            {blocks.map((dep) => (
              <Pressable
                key={dep.id}
                onPress={() => onSelectBead(dep.id)}
                style={({ pressed }) => [styles.depRow, pressed && pressedStyle]}
              >
                <View style={styles.depMain}>
                  <Text style={common.monoId}>{dep.id}</Text>
                  <Text style={styles.depTitle} numberOfLines={1}>
                    {dep.title}
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {children.length > 0 ? (
          <View style={styles.depGroup}>
            <Text style={styles.depGroupLabel}>
              {t('beads.detail.childrenCount', 'Children ({{count}})', {
                count: children.length
              })}
            </Text>
            {children.map((dep) => (
              <Pressable
                key={dep.id}
                onPress={() => onSelectBead(dep.id)}
                style={({ pressed }) => [styles.depRow, pressed && pressedStyle]}
              >
                <View style={styles.depMain}>
                  <Text style={common.monoId}>{dep.id}</Text>
                  <Text style={styles.depTitle} numberOfLines={1}>
                    {dep.title}
                  </Text>
                </View>
                <ChevronRight size={15} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {!bead.parent && blockedBy.length === 0 && blocks.length === 0 && children.length === 0 ? (
          <Text style={styles.mutedLine}>
            {t('beads.detail.noDependencies', 'No dependencies linked.')}
          </Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeadingLeft}>
          <MessageSquare size={15} color={colors.textSecondary} />
          <Text style={styles.sectionTitle}>
            {t('beads.detail.commentsCount', 'Comments ({{count}})', {
              count: bead.comments.length
            })}
          </Text>
        </View>

        {bead.comments.length === 0 ? (
          <Text style={styles.mutedLine}>{t('beads.detail.noComments', 'No comments yet.')}</Text>
        ) : (
          <View style={styles.commentList}>
            {bead.comments.map((comment) => (
              <View key={comment.id} style={styles.commentCard}>
                <View style={styles.commentHeader}>
                  <Text style={styles.commentAuthor}>
                    {comment.author || t('beads.detail.unknownAuthor', 'Unknown')}
                  </Text>
                  <Text style={styles.commentTime}>
                    {formatBeadRelativeTime(comment.createdAt)}
                  </Text>
                </View>
                <Text style={styles.bodyText}>{comment.text}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={styles.commentComposer}>
          <TextInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder={t('beads.detail.commentPlaceholder', 'Add a comment…')}
            placeholderTextColor={colors.textMuted}
            multiline
            style={[common.textInput, styles.commentInput]}
          />
          <Pressable
            onPress={() => void handleSubmitComment()}
            disabled={mutating || commentText.trim().length === 0}
            accessibilityRole="button"
            accessibilityLabel={t('beads.detail.sendCommentAccessibilityLabel', 'Send comment')}
            style={({ pressed }) => [
              styles.sendBtn,
              pressed && pressedStyle,
              (mutating || commentText.trim().length === 0) && styles.disabled
            ]}
          >
            <Send size={16} color={colors.bgBase} />
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <Pressable
          onPress={() => setHistoryOpen((prev) => !prev)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.historyHeader, pressed && pressedStyle]}
        >
          <View style={styles.sectionHeadingLeft}>
            <History size={15} color={colors.textSecondary} />
            <Text style={styles.sectionTitle}>
              {t('beads.detail.historyCount', 'History ({{count}})', { count: history.length })}
            </Text>
          </View>
          {historyOpen ? (
            <ChevronDown size={16} color={colors.textMuted} />
          ) : (
            <ChevronRight size={16} color={colors.textMuted} />
          )}
        </Pressable>

        {historyOpen ? (
          history.length === 0 ? (
            <Text style={styles.mutedLine}>
              {t('beads.detail.noHistory', 'No version history recorded.')}
            </Text>
          ) : (
            <View style={styles.historyList}>
              {history.map((entry) => (
                <View key={`${entry.commitHash}-${entry.commitDate}`} style={styles.historyCard}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.commentAuthor}>
                      {entry.committer || t('beads.detail.systemCommitter', 'System')}
                    </Text>
                    <Text style={styles.commentTime}>
                      {formatBeadRelativeTime(entry.commitDate) || entry.commitDate}
                    </Text>
                  </View>
                  <Text style={styles.historyTitle}>{entry.title}</Text>
                  <Text style={styles.historyMeta}>
                    {beadStatusLabel(t, entry.status)} · {formatBeadPriorityCode(entry.priority)}
                    {entry.assignee ? ` · ${entry.assignee}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          )
        ) : null}
      </View>
    </>
  )
}
