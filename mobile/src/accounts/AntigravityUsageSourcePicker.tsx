import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import {
  ANTIGRAVITY_USAGE_SOURCES,
  type AntigravityUsageSource
} from '../../../src/shared/agent-usage/rate-limits/antigravity-usage-source'
import {
  MobileSegmentedControl,
  type MobileSegment
} from '../components/controls/MobileSegmentedControl'
import { ListRow } from '../components/list/ListGroup'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import type { Translate } from '../i18n/mobile-i18n'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { spacing, typography } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import {
  antigravityUsageSettingsRead,
  antigravityUsageSettingsWrite
} from './antigravity-usage-source-operations'

type AntigravityUsageSettings = {
  antigravityUsageEnabled?: boolean
  antigravityUsageSource?: AntigravityUsageSource
}

function sourceSegments(t: Translate): readonly MobileSegment<AntigravityUsageSource>[] {
  return ANTIGRAVITY_USAGE_SOURCES.map((value) => ({
    value,
    label:
      value === 'both'
        ? t('accounts.antigravity.usageSource.mobileBoth', 'Both')
        : value === 'acp'
          ? t('accounts.antigravity.usageSource.mobileAcp', 'Live ACP')
          : t('accounts.antigravity.usageSource.mobileStatusLine', 'Status line')
  }))
}

function sourceDescription(source: AntigravityUsageSource, t: Translate): string {
  switch (source) {
    case 'both':
      return t(
        'accounts.antigravity.usageSource.bothHelp',
        'Reads running Antigravity chats (agy acp) and interactive agy terminal status-line updates. Freshest reading wins.'
      )
    case 'acp':
      return t(
        'accounts.antigravity.usageSource.acpHelp',
        'Reads running Antigravity chats only. Does not configure or ingest the agy CLI status line.'
      )
    case 'statusline':
      return t(
        'accounts.antigravity.usageSource.statuslineHelp',
        'Reads interactive agy terminal status-line updates only. Makes no local ACP RPC calls.'
      )
  }
}

export function useHostAntigravityUsageSource({
  client,
  connected,
  reloadKey = 0
}: {
  client: RpcClient | null
  connected: boolean
  reloadKey?: number
}) {
  const [settings, setSettings] = useState<AntigravityUsageSettings | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!client || !connected) {
      setSettings(null)
      return
    }
    let cancelled = false
    void antigravityUsageSettingsRead
      .request(client, undefined)
      .then((response) => {
        if (cancelled) {
          return
        }
        const parsed = antigravityUsageSettingsRead.interpret(response)
        setSettings(parsed.accepted ? parsed.value : null)
      })
      .catch(() => {
        if (!cancelled) {
          setSettings(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [client, connected, reloadKey])

  const update = async (change: AntigravityUsageSettings): Promise<string | null> => {
    if (!client || !connected || saving) {
      return null
    }
    setSaving(true)
    try {
      const response = await antigravityUsageSettingsWrite.request(client, change)
      setSettings(antigravityUsageSettingsWrite.interpret(response))
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    } finally {
      setSaving(false)
    }
  }

  const source = settings?.antigravityUsageSource ?? null
  return {
    source,
    saving,
    select: (next: AntigravityUsageSource) =>
      next === source ? Promise.resolve(null) : update({ antigravityUsageSource: next }),
    optIn:
      settings?.antigravityUsageEnabled === undefined
        ? undefined
        : {
            enabled: settings.antigravityUsageEnabled,
            setEnabled: (enabled: boolean) => update({ antigravityUsageEnabled: enabled })
          }
  }
}

/** Segmented picker for a host's Antigravity usage source (Both / Live ACP / Status line). */
export function AntigravityUsageSourcePicker({
  source,
  saving,
  disabled = false,
  inSettings = false,
  hostName,
  optIn,
  onSelect
}: {
  source: AntigravityUsageSource | null
  saving: boolean
  disabled?: boolean
  inSettings?: boolean
  hostName?: string | null
  optIn?: { enabled: boolean; setEnabled: (enabled: boolean) => Promise<string | null> }
  onSelect: (next: AntigravityUsageSource) => void
}): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [confirmEnable, setConfirmEnable] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)
  if (source === null) {
    return null
  }
  const title = hostName
    ? t('accounts.antigravity.usageSource.hostTitle', 'Antigravity usage source ({{host}})', {
        host: hostName
      })
    : t('accounts.antigravity.usageSource.title', 'Antigravity usage source')
  const setEnabled = async (enabled: boolean): Promise<void> => {
    if (optIn) {
      setUpdateError(null)
      setUpdateError(await optIn.setEnabled(enabled))
    }
  }
  return (
    <View
      style={[styles.container, inSettings && styles.inSettings]}
      testID="antigravity-usage-source-picker"
    >
      {optIn ? (
        <ListRow
          title={
            optIn.enabled
              ? t('accounts.antigravity.usage.turnOff', 'Turn off Antigravity usage')
              : t('accounts.antigravity.usage.turnOn', 'Turn on Antigravity usage')
          }
          subtitle={updateError ?? undefined}
          disabled={disabled}
          busy={saving}
          onPress={() => {
            if (optIn.enabled) {
              void setEnabled(false)
            } else {
              setConfirmEnable(true)
            }
          }}
        />
      ) : null}
      {optIn?.enabled !== false ? (
        <>
          <Text style={styles.label}>{title}</Text>
          <MobileSegmentedControl<AntigravityUsageSource>
            segments={sourceSegments(t)}
            selected={source}
            onSelect={(value) => {
              if (!saving && !disabled) {
                onSelect(value)
              }
            }}
            fill
            testIDPrefix="antigravity-usage-source-"
          />
          <Text style={styles.description}>{sourceDescription(source, t)}</Text>
        </>
      ) : null}
      <ConfirmModal
        visible={confirmEnable && !disabled && optIn?.enabled === false}
        title={t('accounts.antigravity.usage.confirmTitle', 'Show Antigravity usage?')}
        message={t(
          'accounts.antigravity.usage.confirmMessage',
          "Checking Antigravity usage from outside apps isn't officially supported, so this is off by default. Turn it on only if you're comfortable with that. Antigravity still works normally in Orca with this off."
        )}
        confirmLabel={t('accounts.antigravity.usage.confirmEnable', 'Turn on')}
        onCancel={() => setConfirmEnable(false)}
        onConfirm={() => {
          setConfirmEnable(false)
          void setEnabled(true)
        }}
      />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  container: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md
  },
  inSettings: {
    paddingHorizontal: spacing.md + 2
  },
  label: {
    fontSize: typography.bodySize,
    fontWeight: '500',
    color: colors.textPrimary
  },
  description: {
    fontSize: typography.captionSize,
    lineHeight: 16,
    color: colors.textSecondary
  }
}))
