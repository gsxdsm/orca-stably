import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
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
  formatBeadRelativeTime,
  formatBeadStatusLabel
} from '../../../src/shared/beads/beads-display'
import type { BeadDetail } from '../../../src/shared/beads/beads-types'
import { feedback, pressedStyle, radii, spacing, type } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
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
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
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
            <Text style={styles.sectionTitle}>Dependencies</Text>
          </View>
          <Pressable
            onPress={() => setAddingBlocker((prev) => !prev)}
            disabled={mutating}
            style={({ pressed }) => [styles.inlineAction, pressed && pressedStyle]}
          >
            <Plus size={14} color={colors.accentBlue} />
            <Text style={styles.inlineActionText}>Add blocker</Text>
          </Pressable>
        </View>

        {addingBlocker ? (
          <View style={styles.blockerForm}>
            <TextInput
              value={blockerInput}
              onChangeText={setBlockerInput}
              placeholder="Blocker bead ID (e.g. orca-123)"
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
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          </View>
        ) : null}

        {bead.parent ? (
          <View style={styles.depGroup}>
            <Text style={styles.depGroupLabel}>Parent / Epic</Text>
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
            <Text style={styles.depGroupLabel}>Blocked by ({blockedBy.length})</Text>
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
                  accessibilityLabel={`Remove blocker ${dep.id}`}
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
            <Text style={styles.depGroupLabel}>Blocks ({blocks.length})</Text>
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
            <Text style={styles.depGroupLabel}>Children ({children.length})</Text>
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
          <Text style={styles.mutedLine}>No dependencies linked.</Text>
        ) : null}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeadingLeft}>
          <MessageSquare size={15} color={colors.textSecondary} />
          <Text style={styles.sectionTitle}>Comments ({bead.comments.length})</Text>
        </View>

        {bead.comments.length === 0 ? (
          <Text style={styles.mutedLine}>No comments yet.</Text>
        ) : (
          <View style={styles.commentList}>
            {bead.comments.map((comment) => (
              <View key={comment.id} style={styles.commentCard}>
                <View style={styles.commentHeader}>
                  <Text style={styles.commentAuthor}>{comment.author || 'Unknown'}</Text>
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
            placeholder="Add a comment…"
            placeholderTextColor={colors.textMuted}
            multiline
            style={[common.textInput, styles.commentInput]}
          />
          <Pressable
            onPress={() => void handleSubmitComment()}
            disabled={mutating || commentText.trim().length === 0}
            accessibilityRole="button"
            accessibilityLabel="Send comment"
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
            <Text style={styles.sectionTitle}>History ({history.length})</Text>
          </View>
          {historyOpen ? (
            <ChevronDown size={16} color={colors.textMuted} />
          ) : (
            <ChevronRight size={16} color={colors.textMuted} />
          )}
        </Pressable>

        {historyOpen ? (
          history.length === 0 ? (
            <Text style={styles.mutedLine}>No version history recorded.</Text>
          ) : (
            <View style={styles.historyList}>
              {history.map((entry, idx) => (
                <View key={`${entry.commitHash}-${idx}`} style={styles.historyCard}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.commentAuthor}>{entry.committer || 'System'}</Text>
                    <Text style={styles.commentTime}>
                      {formatBeadRelativeTime(entry.commitDate) || entry.commitDate}
                    </Text>
                  </View>
                  <Text style={styles.historyTitle}>{entry.title}</Text>
                  <Text style={styles.historyMeta}>
                    {formatBeadStatusLabel(entry.status)} · {formatBeadPriorityCode(entry.priority)}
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

const stylesSheet = themedStyleSheet((colors) => ({
  section: { gap: spacing.sm },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sectionHeadingLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.xsm },
  sectionTitle: { ...type.sectionHeader, color: colors.textSecondary },
  bodyText: { ...type.body, color: colors.textPrimary },
  mutedLine: { ...type.footnote, color: colors.textMuted },
  inlineAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  inlineActionText: { ...type.buttonCompact, color: colors.accentBlue },
  blockerForm: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  blockerInput: { flex: 1 },
  addBtn: {
    paddingHorizontal: spacing.md,
    minHeight: 44,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  addBtnText: { ...type.buttonCompact, color: colors.bgBase },
  depGroup: { gap: spacing.xs },
  depGroupLabel: { ...type.meta, color: colors.textMuted },
  depRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.sm
  },
  depMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  depTitle: { ...type.footnote, color: colors.textPrimary, flex: 1 },
  removeBtn: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgRaised
  },
  commentList: { gap: spacing.sm },
  commentCard: {
    padding: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: spacing.xs
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  commentAuthor: { ...type.chatAuthor, color: colors.textPrimary },
  commentTime: { ...type.meta, color: colors.textMuted },
  commentComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  commentInput: { flex: 1, minHeight: 44, maxHeight: 120 },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs
  },
  historyList: { gap: spacing.sm },
  historyCard: {
    padding: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.bgPanel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    gap: 3
  },
  historyTitle: { ...type.footnote, fontWeight: '600', color: colors.textPrimary },
  historyMeta: { ...type.meta, color: colors.textMuted },
  disabled: { opacity: feedback.disabledOpacity }
}))
