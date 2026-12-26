import type { MobilePushPrompt } from '../../../shared/notifications/mobile-push-contract'
import type { MobileNotificationEvent } from './notifications/runtime-mobile-notification-controller'
import type { PushGatewayClient } from './push-gateway-client'
import type { MobilePushDeliveryMode } from './mobile-push-delivery-policy'
import type { ExecutionHostPushCoverage } from './push-burst-slots'
import type { NotificationReplyTarget } from '../../../shared/notifications/notification-reply'
import type { PushPromptCategoryGate } from './push-prompt-category-gate'
import type { PushReplyCategoryGate } from './push-reply-category-gate'
import type { PushDispatcherRegistry, PushTarget } from './push-target-registry'

export type { PushDispatcherRegistry, PushTarget }

export type PushDispatcherOptions = {
  client: Pick<PushGatewayClient, 'send'>
  registry: PushDispatcherRegistry
  deliveryMode?: MobilePushDeliveryMode
  /** Test seam: lets a suite drive the single retry without real time. */
  scheduleRetry?: (run: () => void, delayMs: number) => void
  coverage?: ExecutionHostPushCoverage
  onRegistrationsDropped?: () => void
  promptCategory?: Pick<PushPromptCategoryGate, 'allows' | 'refresh'>
  promptFor?: (event: MobileNotificationEvent) => MobilePushPrompt | null
  replyFor?: (event: MobileNotificationEvent) => NotificationReplyTarget | null
  replyCategory?: Pick<PushReplyCategoryGate, 'allows' | 'refresh'>
}
