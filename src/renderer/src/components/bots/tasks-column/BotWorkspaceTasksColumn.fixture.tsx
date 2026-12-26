import {
  ChevronRight,
  Cpu,
  LayoutGrid,
  List,
  MessageSquare,
  PanelRightClose,
  Plus,
  Search
} from 'lucide-react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { Button } from '@/components/ui/button'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { BotAvatar } from '../avatars/BotAvatar'
import { BotItemStatusIcon } from '../items/status/BotItemStatusIcon'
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

      <aside className="flex w-[400px] shrink-0 flex-col border-l border-border/60 bg-background">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="relative shrink-0">
              <BotAvatar bot={BOT_STUDIO} className="size-5 rounded text-[10px]" />
              <span className="absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full bg-emerald-500 ring-2 ring-background" />
            </div>
            <span className="text-xs font-semibold text-foreground">Tasks</span>
            <span className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium tabular-nums text-muted-foreground">
              3
            </span>
            <span className="rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">
              Mac Studio
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button type="button" size="xs" className="h-6 gap-1 px-2 text-[11px]">
              <Plus className="size-3" />
              <span>New task</span>
            </Button>
            <Button type="button" variant="ghost" size="icon-xs" className="size-6">
              <LayoutGrid className="size-3.5 text-muted-foreground" />
            </Button>
            <Button type="button" variant="ghost" size="icon-xs" className="size-6">
              <PanelRightClose className="size-3.5 text-muted-foreground" />
            </Button>
          </div>
        </header>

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
          <div className="flex items-center justify-between border-b border-border/50 bg-muted/40 px-3 py-1 text-[11px] font-medium text-muted-foreground">
            <span>In progress</span>
            <span className="tabular-nums">1</span>
          </div>
          <div className="flex items-start gap-2 border-b border-border/40 px-3 py-2">
            <BotItemStatusIcon status="working" className="mt-0.5 animate-pulse" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] tabular-nums text-muted-foreground">#284</span>
                <span className="truncate text-xs font-medium text-foreground">
                  Sync paired host task RPCs
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-0.5 font-medium text-sky-600 dark:text-sky-400">
                  <Cpu className="size-2.5 animate-pulse" />
                  <span>1 live</span>
                </span>
                <span className="ml-auto tabular-nums">1m ago</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-border/50 bg-muted/40 px-3 py-1 text-[11px] font-medium text-muted-foreground">
            <span>Waiting</span>
            <span className="tabular-nums">1</span>
          </div>
          <div className="flex items-start gap-2 border-b border-border/40 px-3 py-2">
            <BotItemStatusIcon status="waiting" className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] tabular-nums text-muted-foreground">#281</span>
                <span className="truncate text-xs font-medium text-foreground">
                  Wait for nightly CI build #9042
                </span>
              </div>
              <div className="mt-0.5 flex items-center text-[10px] text-muted-foreground">
                <span className="ml-auto tabular-nums">20m ago</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <ChevronRight className="size-3" />
              <span>Done</span>
            </span>
            <span className="tabular-nums">4</span>
          </div>
        </div>
      </aside>
    </div>
  )
}

export const perBotTaskCentricView = defineFixture({
  width: 1280,
  render: () => <PerBotTaskCentricShowcase />
})
