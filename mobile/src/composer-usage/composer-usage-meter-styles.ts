import { MESSAGE_TEXT_INSET } from '../components/composer-input/composer-input-styles'
import { radii, spacing, typography } from '../theme/mobile-theme'
import { themedStyleSheet } from '../theme/themed-styles'

export const COMPOSER_USAGE_LABEL_GAP = spacing.xs

export const composerUsageMeterStyles = themedStyleSheet((colors) => ({
  // Hugs the compact meter on narrow panes so the leading model pill keeps all leftover width.
  compactSlot: {
    flexGrow: 0,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center'
  },
  // Centers the wide meter in the generous middle gap on full-screen Duo and iPad panes.
  wideSlot: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    alignItems: 'center',
    minWidth: 0
  },
  meter: {
    justifyContent: 'center',
    gap: 2,
    minHeight: 28,
    maxWidth: '100%',
    borderRadius: radii.pill
  },
  percent: {
    textAlign: 'center'
  },
  barLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: COMPOSER_USAGE_LABEL_GAP
  },
  compactBarLine: {
    gap: 3
  },
  // Inset like the message text below it, so the two share a left edge.
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 20,
    paddingHorizontal: MESSAGE_TEXT_INSET,
    marginBottom: spacing.xs,
    borderRadius: radii.pill
  },
  // Zero-height and clipped, but wide, so a two-word label measures on one line without showing.
  measure: {
    position: 'absolute',
    width: 1000,
    height: 0,
    overflow: 'hidden',
    flexDirection: 'row'
  },
  text: {
    fontSize: typography.captionSize,
    lineHeight: 13,
    color: colors.textSecondary,
    flexShrink: 0,
    fontVariant: ['tabular-nums']
  },
  window: {
    color: colors.textMuted
  }
}))
