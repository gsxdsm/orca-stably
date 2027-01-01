import { useRouteHandoff } from '../navigation/route-handoff'
import { useState } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TransientToast, useTransientToast } from '../components/feedback/TransientToast'
import { ComposerUsageDisplayPicker } from '../composer-usage/ComposerUsageDisplayPicker'
import { ComposerUsagePositionPicker } from '../composer-usage/ComposerUsagePositionPicker'
import { ComposerUsageWindowPicker } from '../composer-usage/ComposerUsageWindowPicker'
import { UsagePaceColorThresholdsPicker } from '../composer-usage/UsagePaceColorThresholdsPicker'
import {
  AntigravityUsageSourcePicker,
  useHostAntigravityUsageSource
} from '../accounts/AntigravityUsageSourcePicker'
import { peekHosts } from '../host-catalog/host-store'
import { useRpcClientContext } from '../transport/connection/client-context'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { ListRow } from '../components/list/ListGroup'
import { Presence } from '../components/motion/AutoHeight'
import { MobileSegmentedControl } from '../components/controls/MobileSegmentedControl'
import { MobileSwitch } from '../components/controls/MobileSwitch'
import { PickerModal, type PickerOption } from '../components/sheets/PickerModal'
import type { Translate } from '../i18n/mobile-i18n'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { hostOs } from '../platform/host-os'
import {
  nativeChatFontFamily,
  resetNativeChatTextSettings,
  updateNativeChatTextSettings,
  useNativeChatTextSettingsSnapshot,
  type NativeChatFont
} from '../session/native-chat/preferences/native-chat-text-settings'
import { useMobileDefaultSessionViewPreference } from '../session/use-mobile-default-session-view-preference'
import { useSideRailStrip } from '../layout/side-rail'
import {
  setRailRingsDuringChats,
  useRailRingsDuringChats
} from '../rail-usage/rail-rings-during-chats-preference'
import {
  setChatHardwareEnterToSend,
  useChatHardwareEnterToSend
} from '../session/native-chat/preferences/mobile-chat-keyboard-settings'
import {
  setBackSwitcherHoldDelay,
  useBackSwitcherHoldDelay,
  type BackSwitcherHoldDelayOption
} from '../session/back-switcher/back-switcher-hold-delay-preference'
import {
  nativeChatLineSpacingSegments,
  NativeChatTextPreview,
  NativeChatTextSizeSlider,
  nativeChatTextSizeLabel,
  StackedRow
} from './native-chat-text-controls'
import { SettingsScreen, SettingsSection, settingsScreenStylesSheet } from './settings-screen-frame'
import { useThemedStyles } from '../theme/themed-styles'

function fontOptions(t: Translate): PickerOption<NativeChatFont>[] {
  // The phone's OS, not the page's 'web'.
  const ios = hostOs() === 'ios'
  return [
    {
      value: 'system',
      label: t('settings.nativeChatText.fontSystem', 'System'),
      subtitle: ios ? 'SF Pro' : 'Roboto'
    },
    {
      value: 'serif',
      label: t('settings.nativeChatText.fontSerif', 'Serif'),
      subtitle: ios ? 'New York' : 'Noto Serif',
      fontFamily: nativeChatFontFamily('serif')
    },
    {
      value: 'mono',
      label: t('settings.nativeChatText.fontMono', 'Monospace'),
      subtitle: t('settings.nativeChatText.fontMonoSubtitle', 'Same as code'),
      fontFamily: nativeChatFontFamily('mono')
    }
  ]
}

function backSwitcherHoldDelayOptions(t: Translate): PickerOption<BackSwitcherHoldDelayOption>[] {
  return [
    {
      value: 'off',
      label: t('settings.nativeChatSettingsScreen.backHoldDelayOff', 'Off'),
      subtitle: t(
        'settings.nativeChatSettingsScreen.backHoldDelayOffHint',
        'Back button always navigates back immediately'
      )
    },
    {
      value: '250',
      label: t('settings.nativeChatSettingsScreen.backHoldDelay250', '0.25s'),
      subtitle: '250 ms'
    },
    {
      value: '500',
      label: t('settings.nativeChatSettingsScreen.backHoldDelay500', '0.5s'),
      subtitle: t('settings.nativeChatSettingsScreen.backHoldDelay500Hint', '500 ms (Default)')
    },
    {
      value: '750',
      label: t('settings.nativeChatSettingsScreen.backHoldDelay750', '0.75s'),
      subtitle: '750 ms'
    },
    {
      value: '1000',
      label: t('settings.nativeChatSettingsScreen.backHoldDelay1000', '1.0s'),
      subtitle: '1000 ms'
    }
  ]
}

export default function NativeChatSettingsScreen({ onBack }: { onBack?: () => void }) {
  const settingsScreenStyles = useThemedStyles(settingsScreenStylesSheet)
  const t = useMobileTranslation()
  const router = useRouteHandoff()
  const clients = useRpcClientContext()
  const connectedHosts = clients
    .getAllClients()
    .filter((entry) => clients.getKnownState(entry.hostId) === 'connected')
    .map((entry) => ({
      hostId: entry.hostId,
      client: entry.client,
      name: peekHosts()?.find((host) => host.id === entry.hostId)?.name ?? null
    }))
  const { settings, stored } = useNativeChatTextSettingsSnapshot()
  const [fontPickerOpen, setFontPickerOpen] = useState(false)
  const [holdDelayPickerOpen, setHoldDelayPickerOpen] = useState(false)
  // The preview follows a drag; the size saves once when it ends.
  const [draggedSize, setDraggedSize] = useState<number | null>(null)
  const size = draggedSize ?? settings.size
  const fonts = fontOptions(t)
  const insets = useSafeAreaInsets()
  const { message, action, showActionToast } = useTransientToast()
  const reset = () => {
    const undo = resetNativeChatTextSettings()
    if (undo) {
      showActionToast(t('settings.nativeChatText.resetDone', 'Text settings reset'), {
        label: t('common.undo', 'Undo'),
        onPress: undo
      })
    }
  }
  const enterToSend = useChatHardwareEnterToSend()
  const enterLabel = t(
    'settings.nativeChatSettingsScreen.hardwareEnterToSend',
    'Enter to send (hardware keyboard)'
  )
  const holdDelayOptions = backSwitcherHoldDelayOptions(t)
  const holdDelay = useBackSwitcherHoldDelay()

  const { defaultView, setDefaultView } = useMobileDefaultSessionViewPreference()
  const chatDefault = defaultView === 'chat'
  const label = t('settings.nativeChatSettingsScreen.openInChat', 'Open agent sessions in chat')
  // Only a window with a side rail (the iPhone Duo's status column) has rings to show.
  const hasSideRail = useSideRailStrip() !== null
  const ringsDuringChats = useRailRingsDuringChats()
  const ringsLabel = t(
    'settings.nativeChatSettingsScreen.railRingsDuringChats',
    'Show usage rings in the side rail during chats'
  )
  // The slider's gesture needs a root here, as Terminal settings has.
  return (
    <GestureHandlerRootView style={settingsScreenStyles.container}>
      <SettingsScreen
        title={t('settings.menuItems.chat', 'Chat')}
        onBack={onBack ?? (() => router.back())}
        overlays={
          <>
            <PickerModal<NativeChatFont>
              visible={fontPickerOpen}
              title={t('settings.nativeChatText.fontPickerTitle', 'Chat font')}
              options={fonts}
              selected={settings.font}
              onSelect={(font) => void updateNativeChatTextSettings({ font })}
              onClose={() => setFontPickerOpen(false)}
            />
            <PickerModal<BackSwitcherHoldDelayOption>
              visible={holdDelayPickerOpen}
              title={t(
                'settings.nativeChatSettingsScreen.backHoldDelayPickerTitle',
                'Quick switcher hold delay'
              )}
              subtitle={t(
                'settings.nativeChatSettingsScreen.backHoldDelayPickerSubtitle',
                'How long to hold the rail Back button before the chat switcher opens.'
              )}
              options={holdDelayOptions}
              selected={holdDelay}
              onSelect={setBackSwitcherHoldDelay}
              onClose={() => setHoldDelayPickerOpen(false)}
            />
            <TransientToast message={message} action={action} bottomInset={insets.bottom} />
          </>
        }
      >
        <NativeChatTextPreview size={size} />
        <SettingsSection
          title={t('settings.nativeChatText.heading', 'Text')}
          footer={t(
            'settings.nativeChatText.footer',
            'Pinch in a chat to change it; it saves here.'
          )}
        >
          <StackedRow
            key="size"
            title={t('settings.nativeChatText.size', 'Text size')}
            value={nativeChatTextSizeLabel(size, t)}
          >
            <NativeChatTextSizeSlider
              size={size}
              onValueChange={setDraggedSize}
              onSlidingComplete={(next) => {
                setDraggedSize(null)
                if (next !== settings.size) {
                  void updateNativeChatTextSettings({ size: next })
                }
              }}
            />
          </StackedRow>
          <ListRow
            key="font"
            title={t('settings.nativeChatText.font', 'Font')}
            value={fonts.find((option) => option.value === settings.font)?.label}
            picker
            onPress={() => setFontPickerOpen(true)}
            testID="chat-text-font"
          />
          <StackedRow
            key="spacing"
            title={t('settings.nativeChatText.lineSpacing', 'Line spacing')}
          >
            <MobileSegmentedControl
              segments={nativeChatLineSpacingSegments(t)}
              selected={settings.lineSpacing}
              onSelect={(lineSpacing) => void updateNativeChatTextSettings({ lineSpacing })}
              fill
              testIDPrefix="chat-text-spacing-"
            />
          </StackedRow>
        </SettingsSection>

        <SettingsSection
          footer={t(
            'settings.nativeChatSettingsScreen.defaultViewFooter',
            'Switch one session from its long-press menu.'
          )}
        >
          <ListRow
            key="chatDefault"
            title={label}
            accessory={
              <MobileSwitch
                accessibilityLabel={label}
                value={chatDefault}
                onValueChange={(next) => setDefaultView(next ? 'chat' : 'terminal')}
              />
            }
          />
        </SettingsSection>

        <SettingsSection
          title={t('settings.nativeChatSettingsScreen.composerUsageHeading', 'USAGE METERS')}
          footer={t(
            'settings.nativeChatSettingsScreen.composerUsageDescription',
            'Chat and agent terminal composers, and the side rail rings, show your chosen window as used or left. Tap a meter or ring for every window, reset times and pace.'
          )}
        >
          <ComposerUsageWindowPicker inSettings />
          <ComposerUsageDisplayPicker inSettings />
          <ComposerUsagePositionPicker inSettings />
          <UsagePaceColorThresholdsPicker inSettings />
          {connectedHosts.map((entry) => (
            <ConnectedHostAntigravityUsageSourceRow
              key={`antigravity-source-${entry.hostId}`}
              client={entry.client}
              hostName={connectedHosts.length > 1 ? entry.name : null}
            />
          ))}
          {hasSideRail ? (
            <ListRow
              key="railRings"
              title={ringsLabel}
              subtitle={t(
                'settings.nativeChatSettingsScreen.railRingsDuringChatsHint',
                'When a chat leaves the status column free. A chat that fills the column always hides them.'
              )}
              accessory={
                <MobileSwitch
                  accessibilityLabel={ringsLabel}
                  value={ringsDuringChats}
                  onValueChange={setRailRingsDuringChats}
                  testID="rail-rings-during-chats"
                />
              }
            />
          ) : null}
        </SettingsSection>
        {hasSideRail ? (
          <SettingsSection
            title={t('settings.nativeChatSettingsScreen.sideRailHeading', 'SIDE RAIL')}
            footer={t(
              'settings.nativeChatSettingsScreen.backHoldDelayFooter',
              'Controls how long to hold the rail Back button before the chat quick-switcher opens. A shorter press always navigates back normally.'
            )}
          >
            <ListRow
              key="backSwitcherHoldDelay"
              title={t(
                'settings.nativeChatSettingsScreen.backHoldDelayLabel',
                'Quick switcher hold delay'
              )}
              subtitle={t(
                'settings.nativeChatSettingsScreen.backHoldDelaySubtitle',
                'Hold the rail Back button to switch chats'
              )}
              value={holdDelayOptions.find((option) => option.value === holdDelay)?.label}
              navigates
              onPress={() => setHoldDelayPickerOpen(true)}
              testID="back-switcher-hold-delay"
            />
          </SettingsSection>
        ) : null}

        <SettingsSection
          title={t('settings.nativeChatSettingsScreen.composerHeading', 'COMPOSER')}
          footer={t(
            'settings.nativeChatSettingsScreen.hardwareEnterDescription',
            'Return sends a chat message; Shift+Return adds a new line. The on-screen keyboard always adds a new line. Terminal keys are unchanged.'
          )}
        >
          <ListRow
            key="hardwareEnter"
            title={enterLabel}
            accessory={
              <MobileSwitch
                accessibilityLabel={enterLabel}
                value={enterToSend}
                onValueChange={(next) => void setChatHardwareEnterToSend(next)}
              />
            }
          />
        </SettingsSection>

        <Presence>
          {stored ? (
            <SettingsSection>
              <ListRow
                key="reset"
                title={t('settings.nativeChatText.reset', 'Reset text settings')}
                onPress={reset}
                testID="chat-text-reset"
              />
            </SettingsSection>
          ) : null}
        </Presence>
      </SettingsScreen>
    </GestureHandlerRootView>
  )
}

function ConnectedHostAntigravityUsageSourceRow({
  client,
  hostName
}: {
  client: RpcClient
  hostName: string | null
}) {
  const usageSource = useHostAntigravityUsageSource({ client, connected: true })
  return (
    <AntigravityUsageSourcePicker
      source={usageSource.source}
      saving={usageSource.saving}
      inSettings
      hostName={hostName}
      onSelect={(next) => {
        void usageSource.select(next)
      }}
    />
  )
}
