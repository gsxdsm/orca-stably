import { memo, useCallback } from 'react'
import { CircleDot } from 'lucide-react-native'
import { View } from 'react-native'
import { ListRow } from '../components/list/ListGroup'
import { PickerModal } from '../components/sheets/PickerModal'
import type { HostProfile } from '../host-catalog/host-profile'
import { useConnectedHostPicker } from '../host-catalog/selection/use-connected-host-picker'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useOpenHostStackRoute } from '../navigation/use-open-host-stack-route'
import { useThemedStyles } from '../theme/themed-styles'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { homeListStylesSheet } from './home-list-styles'

type MobileHomeBeadsSectionProps = {
  connectedHosts: HostProfile[]
}

const sameHosts = (
  previous: MobileHomeBeadsSectionProps,
  next: MobileHomeBeadsSectionProps
): boolean =>
  previous.connectedHosts.length === next.connectedHosts.length &&
  previous.connectedHosts.every((host, at) => host === next.connectedHosts[at])

/** Home's Beads row, opening on a connected computer. */
export const MobileHomeBeadsSection = memo(function MobileHomeBeadsSection(
  props: MobileHomeBeadsSectionProps
) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(homeListStylesSheet)
  const colors = useMobileColors()
  const hostPicker = useConnectedHostPicker(props.connectedHosts)
  const openHostStackRoute = useOpenHostStackRoute()
  const handleOpen = useCallback(
    (hostId: string) =>
      openHostStackRoute(hostId, {
        name: '[hostId]/beads',
        params: { hostId }
      }),
    [openHostStackRoute]
  )

  if (props.connectedHosts.length === 0) {
    return null
  }

  return (
    <>
      <View style={[styles.group, styles.headinglessGroup]}>
        <ListRow
          title={t('home.sections.beads', 'Beads')}
          leading={<CircleDot size={18} color={colors.textSecondary} />}
          navigates={props.connectedHosts.length === 1}
          picker={props.connectedHosts.length > 1}
          onPress={() => hostPicker.pickHost(handleOpen)}
        />
      </View>
      <PickerModal
        title={t('home.listFooter.openBeadsOn', 'Open Beads on')}
        {...hostPicker.pickerProps}
      />
    </>
  )
}, sameHosts)
