import { useState } from 'react'
import {
  Bot,
  CheckCircle2,
  Files,
  Home,
  House,
  ListChecks,
  MessagesSquare,
  PanelRightClose,
  Plug,
  Settings
} from 'lucide-react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { createEmptyRateLimitState } from '../../../../shared/agent-usage/rate-limits/rate-limit-state-factory'
import type {
  ProviderRateLimits,
  RateLimitWindow
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { BotWorkspaceTasksRailButtonView } from '../bots/tasks-column/BotWorkspaceTasksRailButton'
import { ComposerUsageMeter } from './ComposerUsageMeter'
import { UsageRightRail } from './UsageRightRail'
import { UsageRingStrip } from './UsageRingStrip'

const NOW = Date.now()
const HOUR = 60 * 60_000
const DAY = 24 * HOUR

function win(usedPercent: number, windowMinutes: number, resetsInMs: number): RateLimitWindow {
  return { usedPercent, windowMinutes, resetsAt: NOW + resetsInMs, resetDescription: null }
}

function provider(
  id: ProviderRateLimits['provider'],
  windows: Partial<ProviderRateLimits>
): ProviderRateLimits {
  return {
    provider: id,
    session: null,
    weekly: null,
    updatedAt: NOW - 30_000,
    error: null,
    status: 'ok',
    ...windows
  }
}

// Under pace, a little over, and well over pace, so each band shows.
const store = {
  rateLimits: createEmptyRateLimitState({
    claude: provider('claude', {
      session: win(42, 300, 3 * HOUR),
      weekly: win(61, 10_080, 2 * DAY)
    }),
    codex: provider('codex', {
      session: win(57, 300, 2.5 * HOUR),
      weekly: win(20, 10_080, 5 * DAY)
    }),
    grok: provider('grok', { session: win(88, 300, 2 * HOUR), weekly: win(35, 10_080, 6 * DAY) })
  }),
  detectedAgentIds: null,
  ensureDetectedAgents: async (): Promise<TuiAgent[]> => ['claude', 'codex', 'grok']
}

function UnifiedFarRightPluginRailScene({
  initialTasksOpen = false
}: {
  initialTasksOpen?: boolean
}): React.JSX.Element {
  const [tasksOpen, setTasksOpen] = useState(initialTasksOpen)
  const pluginIcons = [
    { id: 'explorer', icon: Files, label: 'Files', active: false },
    { id: 'bot-activity', icon: House, label: 'Home', active: false },
    { id: 'bot-connectors', icon: Plug, label: 'Connectors', active: false },
    { id: 'bot-chats', icon: MessagesSquare, label: 'Chats', active: true }
  ]
  return (
    <div
      className="app-shell-frame flex h-[640px] w-full flex-row overflow-hidden bg-worktree-sidebar text-foreground"
      data-shell-card=""
    >
      {/* Left app rail: navigation only, no duplicate usage rings */}
      <nav
        aria-label="Primary navigation"
        className="flex w-10 shrink-0 flex-col items-center justify-between bg-worktree-sidebar py-3 text-muted-foreground"
      >
        <div className="flex flex-col items-center gap-3.5 pt-6">
          <Home className="size-4" />
          <ListChecks className="size-4 text-foreground" />
          <Bot className="size-4" />
        </div>
        <Settings className="size-4" />
      </nav>

      {/* Main workspace card: bot chat + toggleable per-bot tasks drawer */}
      <div
        data-workspace-shell-content=""
        data-shell-card-right-connected=""
        className="flex min-h-0 min-w-0 flex-1 flex-row overflow-hidden bg-background"
      >
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-(--app-header-height) items-center justify-between border-b border-border/60 px-4 text-xs font-medium">
            <span>Coordinator Bot — Chat</span>
            <span className="text-muted-foreground">macOS Desktop</span>
          </header>
          <div className="flex-1 space-y-3 p-4 text-xs">
            <div className="max-w-md rounded-lg border border-border/60 bg-muted/40 p-3">
              <div className="font-medium text-foreground">Owner</div>
              <p className="mt-1 text-muted-foreground">
                Task bar should be in the far right sidebar with other plugins, along with the usage
                indicators.
              </p>
            </div>
            <div className="max-w-md rounded-lg border border-border/60 bg-card p-3">
              <div className="font-medium text-foreground">Coordinator</div>
              <p className="mt-1 text-muted-foreground">
                Both the per-bot Tasks toggle + badge and the provider usage rings now live together
                in Orca&apos;s single far-right plugin sidebar rail, with popovers opening inward to
                the left.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end border-t border-border/60 px-4 py-2.5">
            <ComposerUsageMeter agent="claude" />
          </div>
        </div>

        {tasksOpen ? (
          <aside
            data-testid="bot-workspace-tasks-column"
            className="flex w-72 shrink-0 flex-col border-l border-border/60 bg-background"
          >
            <header className="flex h-(--app-header-height) items-center justify-between border-b border-border/60 px-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span>Tasks</span>
                <span className="rounded-full bg-amber-500/15 px-1.5 py-px text-[10px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  1 needs you
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTasksOpen(false)}
                aria-label="Hide tasks"
                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <PanelRightClose className="size-3.5" />
              </button>
            </header>
            <div className="divide-y divide-border/40 text-xs">
              <div className="flex items-start gap-2 px-3 py-2.5">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">Review right sidebar rail</div>
                  <div className="text-[10px] text-amber-600 dark:text-amber-400">
                    #142 · needs you
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2 px-3 py-2.5">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-sky-500" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">Inward usage popover</div>
                  <div className="text-[10px] text-muted-foreground">#143 · in progress</div>
                </div>
              </div>
              <div className="flex items-start gap-2 px-3 py-2.5">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">Dark &amp; light theme polish</div>
                  <div className="text-[10px] text-muted-foreground">#144 · done</div>
                </div>
              </div>
            </div>
          </aside>
        ) : null}
      </div>

      {/* Single unified far-right plugin sidebar rail (plugins + Tasks toggle/badge + Usage rings) */}
      <div
        data-right-sidebar-side-rail=""
        data-testid="unified-far-right-plugin-rail"
        className="flex min-h-0 w-10 min-w-[40px] shrink-0 flex-col items-center border-l border-border/60 bg-worktree-sidebar side-activity-bar-windows-inset"
      >
        {pluginIcons.map(({ id, icon: Icon, label, active }) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            className="group relative flex h-10 w-10 shrink-0 items-center justify-center text-tab-inactive-foreground hover:text-tab-active-foreground"
          >
            <span
              className={
                active
                  ? 'flex size-7 items-center justify-center rounded-md bg-pill-active-bg text-tab-active-foreground'
                  : 'flex size-7 items-center justify-center rounded-md bg-pill-bg group-hover:bg-pill-hover-bg'
              }
            >
              <Icon size={18} />
            </span>
          </button>
        ))}
        <BotWorkspaceTasksRailButtonView
          botName="Coordinator"
          open={tasksOpen}
          needsYouCount={1}
          totalOpen={3}
          onToggle={() => setTasksOpen((prev) => !prev)}
        />
        <UsageRingStrip
          orientation="vertical"
          placement="right-rail"
          className="mt-auto mb-3.5 w-full shrink"
        />
      </div>
    </div>
  )
}

export const railRings = defineFixture({
  width: 40,
  store,
  render: () => (
    <div className="flex h-72 justify-end bg-worktree-sidebar">
      <UsageRightRail />
    </div>
  )
})

export const unifiedFarRightPluginRail = defineFixture({
  width: 1120,
  store,
  render: () => <UnifiedFarRightPluginRailScene initialTasksOpen={false} />
})

export const unifiedFarRightPluginRailTasksOpen = defineFixture({
  width: 1120,
  store,
  render: () => <UnifiedFarRightPluginRailScene initialTasksOpen={false} />,
  interact: async (frame) => {
    const btn = frame.querySelector<HTMLButtonElement>(
      '[data-testid="bot-workspace-tasks-rail-button"]'
    )
    btn?.click()
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
})

function stubUsagePopoverApi(): void {
  const api = window.api as unknown as {
    runtime?: { call?: (...args: unknown[]) => Promise<unknown> }
    rateLimits?: {
      get?: () => Promise<unknown>
      refresh?: () => Promise<unknown>
      subscribe?: () => () => void
    }
    claudeAccounts?: { list?: () => Promise<unknown> }
    codexAccounts?: { list?: () => Promise<unknown> }
  }
  if (api.runtime) {
    api.runtime.call = async () => ({
      id: 'fixture',
      ok: true,
      result: { accounts: [], activeAccountId: null },
      _meta: { runtimeId: 'local' }
    })
  }
  if (api.rateLimits) {
    api.rateLimits.get = async () => store.rateLimits
    api.rateLimits.refresh = async () => store.rateLimits
    api.rateLimits.subscribe = () => () => {}
  }
  if (api.claudeAccounts) {
    api.claudeAccounts.list = async () => ({ accounts: [], activeAccountId: null })
  }
  if (api.codexAccounts) {
    api.codexAccounts.list = async () => ({ accounts: [], activeAccountId: null })
  }
}

export const unifiedFarRightPluginRailUsagePopoverOpen = defineFixture({
  width: 1120,
  store,
  setup: stubUsagePopoverApi,
  render: () => <UnifiedFarRightPluginRailScene initialTasksOpen={true} />,
  interact: async (frame) => {
    const ring = frame.querySelector<HTMLButtonElement>('[data-usage-ring="claude"]')
    ring?.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerType: 'mouse'
      })
    )
    await new Promise((resolve) => setTimeout(resolve, 600))
  }
})

export const sidebarRow = defineFixture({
  width: 280,
  store,
  render: () => (
    <div className="bg-worktree-sidebar py-2">
      <UsageRingStrip orientation="horizontal" />
    </div>
  )
})

export const composerMeter = defineFixture({
  width: 360,
  store,
  render: () => (
    <div className="flex justify-end bg-background p-3">
      <ComposerUsageMeter agent="claude" />
    </div>
  )
})
