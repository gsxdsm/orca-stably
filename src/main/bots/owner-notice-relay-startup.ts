// This desktop repeats its paired servers' owner notices to its own phones and banners, and retires
// any bot ask, its own or a server's, once the item is answered.
import type { RuntimeBots } from '../runtime/agent-session/runtime-bots-contract'
import type { RuntimeHostPart } from '../runtime/construction/runtime-host-part'
import type { RuntimeEvents } from '../runtime/events/runtime-events-contract'
import type { MobileDesktopRelayHosts } from '../runtime/mobile-desktop-relay/mobile-desktop-relay-hosts'
import { PairedServerOwnerNotices } from '../runtime/push/notifications/paired-server-owner-notices'
import { parseExecutionHostId } from '../../shared/execution-host/execution-host'
import { notificationDeliveryId } from '../../shared/notifications/notification-delivery-id'
import { startBotItemAskRetirement } from './bot-item-ask-retirement'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

const ShownItem = lazyZodSchema(() => z.object({ item: z.object({ status: z.string() }) }))

const ITEM_READ_TIMEOUT_MS = 10_000

async function serverItemStatus(
  hosts: MobileDesktopRelayHosts,
  environmentId: string,
  itemUid: string
): Promise<string | null | undefined> {
  const response = await hosts.call(
    { environmentId },
    'bots.items.owner.show',
    { item: itemUid },
    {
      timeoutMs: ITEM_READ_TIMEOUT_MS
    }
  )
  if (!response.ok) {
    return response.error.code === 'not_found' ? null : undefined
  }
  const shown = ShownItem.safeParse(response.result)
  return shown.success ? shown.data.item.status : undefined
}

export type OwnerNoticeRelayRuntime = {
  parts: {
    bots: Pick<RuntimeBots, 'botItems'>
    events: Pick<RuntimeEvents, 'mobileNotifications'>
    host: Pick<RuntimeHostPart, 'requireStore'>
  }
}

export function startOwnerNoticeRelay(
  runtime: OwnerNoticeRelayRuntime,
  hosts: MobileDesktopRelayHosts
): () => void {
  const { mobileNotifications } = runtime.parts.events
  const relay = new PairedServerOwnerNotices({
    hosts,
    notify: (notice) =>
      mobileNotifications.dispatchOwnerNotice(
        { ...notice, id: notificationDeliveryId(notice.id, notice.executionHost) },
        runtime.parts.host.requireStore().getSettings().notifications
      ),
    dismiss: (id, executionHost) =>
      mobileNotifications.dismiss(notificationDeliveryId(id, executionHost))
  })
  const stopRelay = relay.start()
  const stopRetirement = startBotItemAskRetirement({
    liveDeliveries: () => mobileNotifications.liveDeliveries(),
    dismiss: (id) => mobileNotifications.dismiss(id),
    onDispatched: (listener) =>
      mobileNotifications.onDispatched((event) =>
        listener(event.type === 'notification' ? event.notificationId : undefined)
      ),
    itemStatus: async (itemUid, executionHost) => {
      if (!executionHost) {
        const store = await runtime.parts.bots.botItems.existingStore(false)
        return store ? ((await store.get(itemUid))?.status ?? null) : null
      }
      const host = parseExecutionHostId(executionHost)
      return host?.kind === 'runtime'
        ? await serverItemStatus(hosts, host.environmentId, itemUid)
        : undefined
    }
  })
  return () => {
    stopRelay()
    stopRetirement()
  }
}
