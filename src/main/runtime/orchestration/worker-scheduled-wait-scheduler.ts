import type { OrchestrationDb } from './db/orchestration-db'
import type { AgentMailPart } from './mailbox/agent-mail-part'
import type { RuntimeOrchestrationPart } from './runtime-orchestration-part'
import type { WorkerScheduledWait } from './db/worker-scheduled-waits'
import { clearWorkerScheduledWait, isWorkerScheduledWaitCurrent } from './db/worker-scheduled-waits'
import {
  sendWorkerReport,
  stopReportId,
  type WorkerTurnStopReportDeps
} from './workers/turn-stops/worker-turn-stop-report'

type ScheduledWaitRuntime = {
  parts: {
    mail: Pick<AgentMailPart, 'notifyMessageArrived'>
    orchestration: Pick<RuntimeOrchestrationPart, 'getOrchestrationDb'>
  }
}

const schedulers = new WeakMap<ScheduledWaitRuntime, WorkerScheduledWaitScheduler>()

export function getWorkerScheduledWaitScheduler(
  runtime: ScheduledWaitRuntime
): WorkerScheduledWaitScheduler {
  let scheduler = schedulers.get(runtime)
  if (!scheduler) {
    scheduler = new WorkerScheduledWaitScheduler(runtime)
    schedulers.set(runtime, scheduler)
  }
  return scheduler
}

export function reportExpiredWorkerWaits(
  db: OrchestrationDb,
  deps: WorkerTurnStopReportDeps
): void {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: SELECT returns all columns of the owned worker_scheduled_waits schema.
  const due = db.db
    .prepare('SELECT * FROM worker_scheduled_waits WHERE reported = 0 AND until_ms <= ?')
    .all(Date.now()) as WorkerScheduledWait[]
  for (const wait of due) {
    const dispatch = db.dispatches.getDispatchContextById(wait.dispatch_id)
    const attachment = db.remoteAttachments.getRemoteDispatchAttachment(wait.dispatch_id)
    const target =
      dispatch?.status === 'dispatched'
        ? { kind: 'local' as const, dispatch }
        : attachment && ['starting', 'ready', 'start_unknown'].includes(attachment.state)
          ? { kind: 'remote' as const, attachment }
          : undefined
    if (!target || !isWorkerScheduledWaitCurrent(db, wait)) {
      clearWorkerScheduledWait(db, wait.dispatch_id)
      continue
    }
    // Expiry is news on its own: no rest can hold it back, and its stable id sends it once.
    const reported = sendWorkerReport(
      db,
      target,
      {
        from: wait.from_handle,
        reason: 'wait-expired',
        lastOutput: `Scheduled wait expired at ${new Date(wait.until_ms).toISOString()} without progress: ${wait.reason}`
      },
      stopReportId(wait.dispatch_id, `scheduled-wait:${wait.message_id}`),
      deps
    )
    if (reported) {
      db.db
        .prepare(
          'UPDATE worker_scheduled_waits SET reported = 1 WHERE dispatch_id = ? AND message_id = ?'
        )
        .run(wait.dispatch_id, wait.message_id)
    }
  }
}

export class WorkerScheduledWaitScheduler {
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly runtime: ScheduledWaitRuntime) {}

  clear(): void {
    if (this.timer) {
      clearTimeout(this.timer)
    }
    this.timer = undefined
  }

  rearm(): void {
    this.clear()
    const db = this.runtime.parts.orchestration.getOrchestrationDb()
    const deadline = db.scheduledWaits.nextWorkerScheduledWaitAtMs()
    if (deadline === null) {
      return
    }
    this.timer = setTimeout(
      () => {
        this.timer = undefined
        try {
          reportExpiredWorkerWaits(this.runtime.parts.orchestration.getOrchestrationDb(), {
            getDb: this.runtime.parts.orchestration.getOrchestrationDb.bind(
              this.runtime.parts.orchestration
            ),
            isWaitingForMail: () => false,
            notify: this.runtime.parts.mail.notifyMessageArrived.bind(this.runtime.parts.mail)
          })
        } catch (error) {
          console.warn('[orchestration] scheduled worker wait expiry failed', error)
        }
        this.rearm()
      },
      Math.min(Math.max(1_000, deadline - Date.now()), 2_147_483_647)
    )
    this.timer.unref?.()
  }
}
