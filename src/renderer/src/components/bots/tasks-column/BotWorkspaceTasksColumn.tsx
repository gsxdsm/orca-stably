import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, ListChecks, Plus, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import { botRefKey } from '@/lib/bot-hosts'
import { openBotHome, useBots } from '@/lib/bot-catalog'
import { useBotHostOffline } from '@/lib/bot-host-views'
import { appStoreActions } from '@/store/actions'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import { useWorkspaceAgent } from '@/lib/bots/workspaces/bot-workspace'
import { useBotHostLabels } from '../hosts/use-bot-host-label'
import { openBotSession } from '../chats/bot-session-open'
import { botItemChatTarget } from '../items/opening/bot-item-chat-target'
import { useBotItems } from '../items/list/use-bot-items'
import { useBotTaskQuickActions } from '../items/BotTaskRowActions'
import { BotTasksCreateDialog } from '../../task-page/bot-tasks/BotTasksCreateDialog'
import { BotHubNeedsYouStrip } from '../../task-page/bot-tasks/BotHubNeedsYouStrip'
import { buildNeedsYouDecisionCards } from '../../task-page/bot-tasks/bot-hub-model'
import type { BotTaskEntry } from '../../task-page/bot-tasks/bot-tasks-filtering'
import {
  BOT_WORKSPACE_TASKS_DEFAULT_WIDTH,
  bucketBotWorkspaceItems,
  clampBotWorkspaceColumnWidth
} from './bot-workspace-tasks-model'
import {
  BotWorkspaceTaskDetailPane,
  BotWorkspaceTaskRow,
  BotWorkspaceTaskSection,
  BotWorkspaceTasksCollapsedRail,
  BotWorkspaceTasksHeader
} from './BotWorkspaceTaskRows'

const OPEN_STORAGE_KEY = 'orca.botWorkspace.tasksColumnOpen'
const WIDTH_STORAGE_KEY = 'orca.botWorkspace.tasksColumnWidth'
const EMPTY_ITEMS: readonly BotItem[] = []

function readStoredOpen(): boolean {
  try {
    const raw = window.localStorage.getItem(OPEN_STORAGE_KEY)
    return raw !== '0' && raw !== 'false'
  } catch {
    return true
  }
}

function readStoredWidth(): number {
  try {
    const raw = window.localStorage.getItem(WIDTH_STORAGE_KEY)
    return raw ? clampBotWorkspaceColumnWidth(Number(raw)) : BOT_WORKSPACE_TASKS_DEFAULT_WIDTH
  } catch {
    return BOT_WORKSPACE_TASKS_DEFAULT_WIDTH
  }
}

/**
 * First-class, collapsible & resizable task column rendered directly alongside a bot's chat
 * inside its workspace (for both local and paired-server bots on Desktop & Web).
 */
export function BotWorkspaceTasksColumn({
  workspaceId
}: {
  workspaceId: string
}): React.JSX.Element | null {
  const resolved = useWorkspaceAgent(workspaceId)
  const bot = resolved?.isOwnWorkspace ? resolved.agent : null
  if (!bot) {
    return null
  }
  return <BotWorkspaceTasksColumnInner key={botRefKey(bot)} bot={bot} />
}

function BotWorkspaceTasksColumnInner({ bot }: { bot: Bot }): React.JSX.Element {
  const t = useTranslate()
  const now = useNow(60_000)
  const allBots = useBots()
  const hostLabels = useBotHostLabels(
    useMemo(() => {
      const ids = allBots.map((b) => b.hostId)
      if (!ids.includes(bot.hostId)) {
        ids.push(bot.hostId)
      }
      return ids
    }, [allBots, bot.hostId])
  )
  const hostLabel = hostLabels.get(bot.hostId) ?? null
  const offline = useBotHostOffline(bot.hostId)
  const { read, landed, state, retry } = useBotItems(bot)

  const [open, setOpen] = useState<boolean>(readStoredOpen)
  const [width, setWidth] = useState<number>(readStoredWidth)
  const [query, setQuery] = useState('')
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [showClosed, setShowClosed] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const draggingRef = useRef(false)
  const quickActions = useBotTaskQuickActions()

  const toggleOpen = useCallback(() => {
    setOpen((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(OPEN_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors.
      }
      return next
    })
  }, [])

  const startResize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault()
      draggingRef.current = true
      const startX = event.clientX
      const startWidth = width

      const onMove = (moveEvent: PointerEvent): void => {
        if (draggingRef.current) {
          setWidth(clampBotWorkspaceColumnWidth(startWidth + (startX - moveEvent.clientX)))
        }
      }

      const onUp = (upEvent: PointerEvent): void => {
        draggingRef.current = false
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        const finalWidth = clampBotWorkspaceColumnWidth(startWidth + (startX - upEvent.clientX))
        setWidth(finalWidth)
        try {
          window.localStorage.setItem(WIDTH_STORAGE_KEY, String(finalWidth))
        } catch {
          // Ignore storage errors.
        }
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [width]
  )

  useEffect(() => {
    setSelectedUid(null)
    setQuery('')
  }, [bot.id, bot.hostId])

  const items = read?.items ?? EMPTY_ITEMS
  const buckets = useMemo(() => bucketBotWorkspaceItems(items, query, now), [items, query, now])

  const botKey = botRefKey(bot)
  const needsYouEntries = useMemo<BotTaskEntry[]>(
    () =>
      buckets.needsYou.map((item) => ({
        key: `${bot.hostId}\0${item.uid}`,
        botKey,
        bot,
        hostLabel,
        item
      })),
    [buckets.needsYou, bot, botKey, hostLabel]
  )
  const needsYouCards = useMemo(
    () => buildNeedsYouDecisionCards(needsYouEntries, now),
    [needsYouEntries, now]
  )

  const selectedItem = useMemo(
    () => (selectedUid ? (items.find((item) => item.uid === selectedUid) ?? null) : null),
    [items, selectedUid]
  )

  const handleJumpToItemChat = useCallback(
    (item: BotItem) => {
      const target = botItemChatTarget(bot, item)
      if (target.sessionId) {
        openBotSession(bot, target.sessionId)
      } else {
        openBotHome(bot)
      }
    },
    [bot]
  )

  const handleOpenHub = useCallback(() => {
    appStoreActions.openTaskPage({}, { recordTasksInteraction: false })
  }, [])

  if (!open) {
    return (
      <BotWorkspaceTasksCollapsedRail
        botName={bot.name}
        needsYouCount={buckets.needsYou.length}
        totalOpen={buckets.totalOpen}
        onExpand={toggleOpen}
      />
    )
  }

  return (
    <aside
      aria-label={t('botWorkspaceTasks.columnLabel', '{{name}} tasks', { name: bot.name })}
      data-testid="bot-workspace-tasks-column"
      style={{ width }}
      className="relative flex min-h-0 shrink-0 flex-col border-l border-border/60 bg-background"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t('botWorkspaceTasks.resize', 'Resize tasks panel')}
        onPointerDown={startResize}
        className="absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize hover:bg-primary/20"
      />

      <BotWorkspaceTasksHeader
        bot={bot}
        hostLabel={hostLabel}
        offline={offline}
        totalOpen={buckets.totalOpen}
        onNewTask={() => setCreateOpen(true)}
        onOpenHub={handleOpenHub}
        onCollapse={toggleOpen}
      />

      {selectedItem ? (
        <BotWorkspaceTaskDetailPane
          bot={bot}
          item={selectedItem}
          onBack={() => setSelectedUid(null)}
          onJumpToChat={handleJumpToItemChat}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {state === 'failed' ? (
            <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              <span>{t('botWorkspaceTasks.loadFailed', 'Could not load tasks.')}</span>
              <Button variant="ghost" size="xs" className="h-6 gap-1" onClick={retry}>
                <RefreshCw className="size-3" aria-hidden />
                {t('common.retry', 'Retry')}
              </Button>
            </div>
          ) : null}

          <BotHubNeedsYouStrip
            cards={needsYouCards}
            multiMachine={false}
            selectedKey={null}
            onSelectEntry={(entry) => setSelectedUid(entry.item.uid)}
            compact
          />

          {items.length > 0 ? (
            <div className="shrink-0 border-b border-border/50 px-3 py-1.5">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-2 size-3 text-muted-foreground"
                  aria-hidden
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('botWorkspaceTasks.searchPlaceholder', 'Filter {{name}} tasks…', {
                    name: bot.name
                  })}
                  className="h-6 w-full rounded-md border border-border/60 bg-muted/30 pr-2 pl-6 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary/50 focus:outline-none"
                />
              </div>
            </div>
          ) : null}

          <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
            {!landed && items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-xs text-muted-foreground">
                {t('bots.items.loading', 'Loading items…')}
              </div>
            ) : buckets.totalOpen === 0 &&
              buckets.snoozed.length === 0 &&
              buckets.closed.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2.5 px-4 py-12 text-center">
                <ListChecks className="size-5 text-muted-foreground" aria-hidden />
                <p className="text-xs font-medium text-foreground">
                  {query
                    ? t('botTasks.empty.noMatchTitle', 'No matching tasks')
                    : t('botWorkspaceTasks.emptyTitle', 'No tasks for {{name}} yet', {
                        name: bot.name
                      })}
                </p>
                {!query ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    className="gap-1 text-xs"
                    onClick={() => setCreateOpen(true)}
                    disabled={offline}
                  >
                    <Plus className="size-3" aria-hidden />
                    {t('botTasks.newTask', 'New task')}
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                <BotWorkspaceTaskSection
                  bot={bot}
                  title={t('bots.items.status.working', 'In progress')}
                  items={buckets.working}
                  now={now}
                  offline={offline}
                  onSelect={(item) => setSelectedUid(item.uid)}
                  quickActions={quickActions.actions}
                />
                <BotWorkspaceTaskSection
                  bot={bot}
                  title={t('bots.items.status.waiting', 'Waiting')}
                  items={buckets.waiting}
                  now={now}
                  offline={offline}
                  onSelect={(item) => setSelectedUid(item.uid)}
                  quickActions={quickActions.actions}
                />
                <BotWorkspaceTaskSection
                  bot={bot}
                  title={t('bots.items.status.planned', 'Planned')}
                  items={buckets.planned}
                  now={now}
                  offline={offline}
                  onSelect={(item) => setSelectedUid(item.uid)}
                  quickActions={quickActions.actions}
                />
                <BotWorkspaceTaskSection
                  bot={bot}
                  title={t('bots.items.group.snoozed', 'Snoozed')}
                  items={buckets.snoozed}
                  now={now}
                  offline={offline}
                  onSelect={(item) => setSelectedUid(item.uid)}
                  quickActions={quickActions.actions}
                />
                {buckets.closed.length > 0 ? (
                  <section aria-label={t('botTasks.tabs.closed', 'Done')}>
                    <button
                      type="button"
                      onClick={() => setShowClosed((prev) => !prev)}
                      data-testid="bot-workspace-tasks-toggle-done"
                      className="flex w-full items-center justify-between border-b border-border/50 bg-muted/30 px-3 py-1.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    >
                      <span className="inline-flex items-center gap-1">
                        {showClosed ? (
                          <ChevronDown className="size-3" aria-hidden />
                        ) : (
                          <ChevronRight className="size-3" aria-hidden />
                        )}
                        <span>{t('botWorkspaceTasks.doneSection', 'Done')}</span>
                      </span>
                      <span className="tabular-nums">{buckets.closed.length}</span>
                    </button>
                    {showClosed
                      ? buckets.closed.map((item) => (
                          <BotWorkspaceTaskRow
                            key={item.uid}
                            bot={bot}
                            item={item}
                            now={now}
                            offline={offline}
                            onSelect={() => setSelectedUid(item.uid)}
                            quickActions={quickActions.actions}
                          />
                        ))
                      : null}
                  </section>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}

      <BotTasksCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        bots={allBots.length > 0 ? allBots : [bot]}
        hostLabels={hostLabels}
        defaultBotKey={botKey}
        onCreated={({ item }) => {
          setSelectedUid(item.uid)
        }}
      />
      {quickActions.dialogs}
    </aside>
  )
}
