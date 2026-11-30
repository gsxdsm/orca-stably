import type { RefObject } from 'react'
import type { TextInputProps, TextInputInstance } from 'react-native'
import { themedStyleSheet } from '../../../../theme/themed-styles'
import type {
  MobileComposerImagePasteHandler,
  MobileComposerPastedImage
} from '../mobile-native-chat-composer-image-paste'

export type MobileNativeChatComposerFieldProps = Omit<
  TextInputProps,
  'value' | 'children' | 'onScroll' | 'style'
> & {
  value: string
  skillToken: string | null
  onKeyboardSubmit?: (alternate: boolean) => void
  dictating?: boolean
  /** The page's DOM paste event; native fields have none. */
  onWebPaste?: (event: ClipboardEvent) => void
  // Dictation heard so far, shown between the draft's halves without becoming part of its value.
  dictationPreview?: { before: string; text: string; after: string } | null
  ref?: RefObject<TextInputInstance | null>
  /** Lowers the field's height cap (never raises it, on either platform); it scrolls past it. */
  maxHeight?: number
  onPasteImages?: MobileComposerImagePasteHandler
  readClipboardImage?: () => Promise<MobileComposerPastedImage | null>
}

// Use the field’s exact font so the web overlay and transparent textarea occupy identical space.
export const mobileNativeChatComposerSkillStylesSheet = themedStyleSheet((colors) => ({
  token: {
    color: colors.skillToken,
    backgroundColor: colors.skillTokenSurface
  },
  dictationPreview: {
    color: colors.textMuted
  }
}))
