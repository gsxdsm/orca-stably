import { ChevronRight, List, MessageSquare, Search } from 'lucide-react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { BotAvatar } from '../avatars/BotAvatar'
import { useBotTaskQuickActions } from '../items/BotTaskRowActions'
import { BotWorkspaceTaskSection, BotWorkspaceTasksHeader } from './BotWorkspaceTaskRows'
import { buildNeedsYouDecisionCards } from '../../task-page/bot-tasks/bot-hub-model'
import { BotHubNeedsYouStrip } from '../../task-page/bot-tasks/BotHubNeedsYouStrip'
import type { BotTaskEntry } from '../../task-page/bot-tasks/bot-tasks-filtering'

const NOW = Date.parse('2026-12-18T16:00:00Z')

const BOT_STUDIO = {
  id: 'bot-studio',
  name: 'Builder Bot',
  hostId: LOCAL_EXECUTION_HOST_ID,
  folderWorkspaceId: 'ws-studio',
  agent: 'codex',
  paused: false,
  avatar: 'mascot',
  avatarColor: '#3b82f6'
} as unknown as Bot

const NEEDS_ENTRY: BotTaskEntry = {
  key: `${BOT_STUDIO.hostId}\0u1`,
  botKey: `${BOT_STUDIO.hostId}\0${BOT_STUDIO.id}`,
  bot: BOT_STUDIO,
  hostLabel: 'Mac Studio',
  item: {
    uid: 'u1',
    number: 283,
    title: 'Confirm cross-machine task move UX',
    description:
      'Should cross-host reassignment copy and cancel the source task with a confirmation?',
    doneMeans: 'Desktop, Web, and Mobile use the same handoff contract.',
    status: 'needs_you',
    version: 3,
    links: [],
    owner: { botId: BOT_STUDIO.id, name: BOT_STUDIO.name },
    chat: { id: 'chat-home', kind: 'home', title: 'Home Chat' },
    madeBy: null,
    people: [],
    question: {
      eventId: 'ev-ask-283',
      text: 'Should cross-host reassignment copy and cancel the source task?',
      gist: 'Confirm copy + cancel handoff for cross-host move',
      decisions: [
        {
          question: 'How should cross-host task moves work?',
          replies: [
            { label: 'Copy + cancel source', detail: 'Keeps full audit trail', recommended: true },
            { label: 'Move without note', recommended: false }
          ]
        }
      ]
    },
    closeNote: null,
    wait: null,
    lastEventId: 'e12',
    othersLastEventId: 'e12',
    snoozedUntil: null,
    lastActivityAt: NOW - 120_000,
    createdAt: NOW - 3_600_000,
    updatedAt: NOW - 120_000,
    closedAt: null
  } as BotItem
}

function PerBotTaskCentricShowcase(): React.JSX.Element {
  const needsYouCards = buildNeedsYouDecisionCards([NEEDS_ENTRY], NOW)
  const quickActions = useBotTaskQuickActions()
  const workingItem: BotItem = {
    ...NEEDS_ENTRY.item,
    uid: 'u2',
    number: 284,
    title: 'Sync paired host task RPCs',
    status: 'working',
    question: null,
    links: [
      {
        kind: 'dispatch',
        ref: 'ctx_live_1',
        latest: null,
        title: 'Run RPC parity suite',
        state: 'working',
        host: 'Mac Studio',
        startedAt: NOW - 60_000,
        settledAt: null,
        report: null,
        pr: null
      }
    ],
    lastActivityAt: NOW - 60_000
  }
  const waitingItem: BotItem = {
    ...NEEDS_ENTRY.item,
    uid: 'u3',
    number: 281,
    title: 'Wait for nightly CI build #9042',
    status: 'waiting',
    question: null,
    wait: { text: 'CI workflow completion', at: NOW + 1_800_000 },
    lastActivityAt: NOW - 1_200_000
  }

  return (
    <div className="flex h-[740px] w-[1240px] overflow-hidden rounded-lg border border-border bg-background">
      <div className="flex w-11 shrink-0 flex-col items-center gap-3 border-r border-border/60 bg-sidebar py-3">
        <div className="relative flex size-8 items-center justify-center rounded-md text-muted-foreground">
          <List className="size-4" />
          <span className="absolute -top-1 -right-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-semibold text-white">
            1
          </span>
        </div>
        <div className="flex size-8 items-center justify-center rounded-md bg-accent">
          <BotAvatar bot={BOT_STUDIO} className="size-5 rounded text-[10px]" />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <BotAvatar bot={BOT_STUDIO} className="size-6 rounded-md text-xs" />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <span>Builder Bot</span>
                <span className="rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">
                  Mac Studio
                </span>
              </div>
              <div className="text-[11px] text-muted-foreground">Home Chat · Codex</div>
            </div>
          </div>
        </div>

        <div className="scrollbar-sleek flex flex-1 flex-col gap-4 overflow-y-auto p-5 text-xs">
          <div className="max-w-[560px] self-end rounded-lg bg-primary/10 px-3.5 py-2.5 text-foreground">
            Check the cross-machine move flow and wait on nightly CI build #9042 before merging.
          </div>
          <div className="max-w-[600px] rounded-lg border border-border/60 bg-muted/20 px-3.5 py-2.5 leading-relaxed text-foreground">
            <p className="font-medium">Working on it — I tracked both tasks in the Tasks column:</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-muted-foreground">
              <li>
                <span className="font-medium text-foreground">#283</span> Needs your decision on
                copy + cancel handoff semantics.
              </li>
              <li>
                <span className="font-medium text-foreground">#281</span> Waiting on nightly CI
                build #9042 to complete.
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border/60 p-3">
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
            <span>Message Builder Bot…</span>
            <MessageSquare className="size-3.5" />
          </div>
        </div>
      </div>

      <aside className="flex w-[380px] shrink-0 flex-col border-l border-border/60 bg-background">
        <BotWorkspaceTasksHeader
          bot={BOT_STUDIO}
          hostLabel="FusionStudio"
          offline={false}
          totalOpen={3}
          onNewTask={() => {}}
          onOpenHub={() => {}}
          onCollapse={() => {}}
          reserveClosedRightSidebarToggleSpace={false}
        />

        <BotHubNeedsYouStrip
          cards={needsYouCards}
          multiMachine={false}
          selectedKey={null}
          onSelectEntry={() => {}}
          compact
        />

        <div className="border-b border-border/50 px-3 py-1.5">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
            <input
              type="search"
              readOnly
              placeholder="Filter Builder Bot tasks…"
              className="h-6 w-full rounded-md border border-border/60 bg-muted/30 pr-2 pl-6 text-xs text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <div className="scrollbar-sleek flex-1 overflow-y-auto">
          <BotWorkspaceTaskSection
            bot={BOT_STUDIO}
            title="In progress"
            items={[workingItem]}
            now={NOW}
            onSelect={() => {}}
            quickActions={quickActions.actions}
          />
          <BotWorkspaceTaskSection
            bot={BOT_STUDIO}
            title="Waiting"
            items={[waitingItem]}
            now={NOW}
            onSelect={() => {}}
            quickActions={quickActions.actions}
          />

          <div className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ChevronRight className="size-3" />
              <span>Done</span>
            </span>
            <span className="tabular-nums">4</span>
          </div>
        </div>
        {quickActions.dialogs}
      </aside>
    </div>
  )
}

export const perBotTaskCentricView = defineFixture({
  width: 1280,
  render: () => <PerBotTaskCentricShowcase />
})

function HeaderWithFloatingTogglePreview({
  columnWidth,
  withStandaloneRightRail
}: {
  columnWidth: number
  withStandaloneRightRail: boolean
}): React.JSX.Element {
  return (
    <div
      className="app-shell-frame relative flex h-[220px] overflow-hidden rounded-lg border border-border"
      data-shell-card=""
    >
      <div className="flex min-w-0 flex-1 overflow-hidden">
        <div
          className="flex min-w-0 flex-1 overflow-hidden"
          data-workspace-shell-content=""
          data-shell-card-inset-left=""
        >
          <div className="flex min-w-0 flex-1 flex-col border-r border-border/60 bg-background">
            <div className="flex h-(--app-header-height) shrink-0 items-center border-b border-border/60 px-3 text-xs text-muted-foreground">
              Home Chat
            </div>
          </div>
          <aside
            style={{ width: columnWidth }}
            className="relative flex min-h-0 shrink-0 flex-col bg-background"
          >
            <BotWorkspaceTasksHeader
              bot={BOT_STUDIO}
              hostLabel="FusionStudio"
              offline={false}
              totalOpen={1}
              onNewTask={() => {}}
              onOpenHub={() => {}}
              onCollapse={() => {}}
              reserveClosedRightSidebarToggleSpace
            />
            <div className="border-b border-border/50 px-3 py-1.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
                <input
                  type="search"
                  readOnly
                  placeholder="Filter Central Command tasks…"
                  className="h-6 w-full rounded-md border border-border/60 bg-muted/30 pr-2 pl-6 text-xs text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </div>
          </aside>
        </div>
      </div>

      {withStandaloneRightRail ? (
        <aside
          data-usage-right-rail=""
          className="flex w-10 min-w-[40px] shrink-0 flex-col items-center border-l border-border/60 bg-worktree-sidebar"
        />
      ) : null}

      <div className="pointer-events-none absolute top-0 right-0 z-10 flex h-(--app-header-height) items-center pb-px">
        <span className="sidebar-toggle relative mr-2">
          <SidebarToggleIcon side="right" size={16} />
        </span>
      </div>
    </div>
  )
}

export const macHeaderDefaultWidth = defineFixture({
  width: 620,
  store: { rightSidebarOpen: false },
  render: () => (
    <HeaderWithFloatingTogglePreview columnWidth={380} withStandaloneRightRail={false} />
  )
})

export const macHeaderNarrowWidth = defineFixture({
  width: 540,
  store: { rightSidebarOpen: false },
  render: () => (
    <HeaderWithFloatingTogglePreview columnWidth={300} withStandaloneRightRail={false} />
  )
})

export const macHeaderWithRightRail = defineFixture({
  width: 660,
  store: { rightSidebarOpen: false },
  render: () => <HeaderWithFloatingTogglePreview columnWidth={380} withStandaloneRightRail />
})
