// @vitest-environment happy-dom
import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItem } from '../../../../../shared/bots/items/bot-items'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { countActiveBotItemWork } from './bot-item-close-work'
import { BotTaskRowActionsMenu, useBotTaskQuickActions } from './BotTaskRowActions'
import { BotItemEditDialog } from './BotItemEditDialog'

const {
  setBotItemsStatusMock,
  editBotItemMock,
  callBotRpcMock,
  rereadBotItemsMock,
  rereadViewMock
} = vi.hoisted(() => ({
  setBotItemsStatusMock: vi.fn(),
  editBotItemMock: vi.fn(),
  callBotRpcMock: vi.fn(),
  rereadBotItemsMock: vi.fn(),
  rereadViewMock: vi.fn()
}))

vi.mock('@/lib/bot-hosts', () => ({
  botRefKey: (bot: { hostId: string; id: string }) => `${bot.hostId}\0${bot.id}`,
  callBotRpc: callBotRpcMock
}))

vi.mock('@/lib/bot-catalog', () => ({
  useBots: () => [BOT_LOCAL, BOT_OTHER],
  useHostBots: () => [BOT_LOCAL, BOT_OTHER],
  readHostBots: () => [BOT_LOCAL, BOT_OTHER],
  subscribeToBotChanges: () => () => {}
}))

vi.mock('../hosts/use-bot-host-label', () => ({
  useBotHostLabels: () => new Map([[LOCAL_EXECUTION_HOST_ID, 'Mac Studio']])
}))

vi.mock('../hosts/bot-host-capability', () => ({
  botHostTakes: () => true
}))

vi.mock('./list/use-bot-items', () => ({
  setBotItemsStatus: setBotItemsStatusMock,
  rereadBotItems: rereadBotItemsMock
}))

vi.mock('./use-bot-item-view', () => ({
  rereadBotItemView: rereadViewMock
}))

vi.mock('./bot-item-owner-writes', () => ({
  editBotItem: editBotItemMock
}))

const BOT_LOCAL = {
  id: 'bot-1',
  name: 'Builder Bot',
  hostId: LOCAL_EXECUTION_HOST_ID,
  folderWorkspaceId: 'ws-1',
  agent: 'codex',
  paused: false
} as unknown as Bot

const BOT_OTHER = {
  id: 'bot-2',
  name: 'Ops Bot',
  hostId: LOCAL_EXECUTION_HOST_ID,
  folderWorkspaceId: 'ws-2',
  agent: 'claude',
  paused: false
} as unknown as Bot

function makeItem(overrides: Partial<BotItem> = {}): BotItem {
  return {
    uid: 'item-1',
    number: 42,
    title: 'Ship modify and close controls',
    description: 'Add buttons to header and rows',
    doneMeans: 'Users can edit and close tasks cleanly',
    status: 'working',
    version: 2,
    links: [],
    owner: { botId: BOT_LOCAL.id, name: BOT_LOCAL.name },
    assignee: { kind: 'bot', botId: BOT_LOCAL.id, name: BOT_LOCAL.name },
    chat: { id: 'chat-1', kind: 'home', title: 'Home Chat' },
    madeBy: null,
    people: [],
    question: null,
    closeNote: null,
    wait: null,
    lastEventId: 'e5',
    othersLastEventId: 'e5',
    snoozedUntil: null,
    lastActivityAt: Date.now(),
    createdAt: Date.now() - 60_000,
    updatedAt: Date.now(),
    closedAt: null,
    ...overrides
  }
}

function RowHarness({ item }: { item: BotItem }): React.JSX.Element {
  const { actions, dialogs } = useBotTaskQuickActions()
  return (
    <div>
      <BotTaskRowActionsMenu bot={BOT_LOCAL} item={item} actions={actions} alwaysVisible />
      {dialogs}
    </div>
  )
}

describe('countActiveBotItemWork', () => {
  it('counts only live workers and active automations', () => {
    const item = makeItem({
      links: [
        {
          kind: 'dispatch',
          ref: 'ctx_live',
          latest: null,
          title: 'Active worker',
          state: 'working',
          host: null,
          startedAt: null,
          settledAt: null,
          report: null,
          pr: null
        },
        {
          kind: 'dispatch',
          ref: 'ctx_done',
          latest: null,
          title: 'Finished worker',
          state: 'completed',
          host: null,
          startedAt: null,
          settledAt: null,
          report: null,
          pr: null
        },
        {
          kind: 'automation',
          ref: 'auto_1',
          name: 'Nightly check',
          active: true
        },
        {
          kind: 'automation',
          ref: 'auto_2',
          name: 'Paused check',
          active: false
        }
      ]
    })

    expect(countActiveBotItemWork(item)).toEqual({
      liveWorkers: 1,
      activeAutomations: 1,
      total: 2
    })
  })
})

describe('BotTaskRowActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setBotItemsStatusMock.mockResolvedValue({ items: [] })
    editBotItemMock.mockImplementation(async (_bot, _uid, params) => ({
      item: makeItem({
        title: params.title ?? 'Ship modify and close controls',
        doneMeans: params.doneMeans ?? 'Users can edit and close tasks cleanly'
      }),
      eventId: 'e6',
      woke: false
    }))
    callBotRpcMock.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
  })

  it('marks an open task Done immediately when no active linked work exists', async () => {
    const item = makeItem()
    render(<RowHarness item={item} />)

    fireEvent.click(screen.getByTestId('bot-task-row-done-42'))

    await waitFor(() => {
      expect(setBotItemsStatusMock).toHaveBeenCalledWith(BOT_LOCAL, ['item-1'], 'done', undefined)
      expect(rereadBotItemsMock).toHaveBeenCalledWith(BOT_LOCAL, ['item-1'])
      expect(rereadViewMock).toHaveBeenCalledWith(BOT_LOCAL, 'item-1')
    })
  })

  it('prompts for confirmation before closing a task with active linked work', async () => {
    const item = makeItem({
      links: [
        {
          kind: 'dispatch',
          ref: 'ctx_live',
          latest: null,
          title: 'Running worker',
          state: 'working',
          host: null,
          startedAt: null,
          settledAt: null,
          report: null,
          pr: null
        }
      ]
    })
    render(<RowHarness item={item} />)

    fireEvent.click(screen.getByTestId('bot-task-row-done-42'))
    expect(setBotItemsStatusMock).not.toHaveBeenCalled()

    const dialog = await screen.findByTestId('bot-item-close-confirm-dialog')
    expect(dialog).toBeTruthy()

    const reasonInput = screen.getByLabelText(/close note/i)
    fireEvent.change(reasonInput, { target: { value: 'Shipped manually' } })
    fireEvent.click(screen.getByTestId('bot-item-close-confirm-submit'))

    await waitFor(() => {
      expect(setBotItemsStatusMock).toHaveBeenCalledWith(
        BOT_LOCAL,
        ['item-1'],
        'done',
        'Shipped manually'
      )
    })
  })

  it('reopens a closed task directly from the row action', async () => {
    const item = makeItem({ status: 'done', closedAt: Date.now() })
    render(<RowHarness item={item} />)

    fireEvent.click(screen.getByTestId('bot-task-row-reopen-42'))

    await waitFor(() => {
      expect(setBotItemsStatusMock).toHaveBeenCalledWith(
        BOT_LOCAL,
        ['item-1'],
        'working',
        undefined
      )
    })
  })
})

describe('BotItemEditDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setBotItemsStatusMock.mockResolvedValue({ items: [] })
    editBotItemMock.mockImplementation(async (_bot, _uid, params) => ({
      item: makeItem({
        title: params.title ?? 'Ship modify and close controls',
        doneMeans: params.doneMeans ?? 'Users can edit and close tasks cleanly'
      }),
      eventId: 'e7',
      woke: false
    }))
    callBotRpcMock.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
  })

  it('submits title, doneMeans, waiting status with note, and same-host bot reassignment', async () => {
    const onOpenChange = vi.fn()
    const item = makeItem()

    render(<BotItemEditDialog open onOpenChange={onOpenChange} bot={BOT_LOCAL} item={item} />)

    fireEvent.change(screen.getByLabelText(/title/i), {
      target: { value: 'Updated task title' }
    })
    fireEvent.change(screen.getByLabelText(/done means/i), {
      target: { value: 'CI green and deployed' }
    })
    fireEvent.change(screen.getByTestId('bot-item-edit-status-select'), {
      target: { value: 'waiting' }
    })
    fireEvent.change(screen.getByTestId('bot-item-edit-wait-note'), {
      target: { value: 'Waiting on review' }
    })
    fireEvent.change(screen.getByTestId('bot-item-edit-assignee-select'), {
      target: { value: `bot:${LOCAL_EXECUTION_HOST_ID}:${BOT_OTHER.id}` }
    })

    fireEvent.click(screen.getByTestId('bot-item-edit-submit'))

    await waitFor(() => {
      expect(editBotItemMock).toHaveBeenCalledWith(BOT_LOCAL, 'item-1', {
        expectedVersion: 2,
        title: 'Updated task title',
        doneMeans: 'CI green and deployed'
      })
      expect(setBotItemsStatusMock).toHaveBeenCalledWith(
        BOT_LOCAL,
        ['item-1'],
        'waiting',
        'Waiting on review'
      )
      expect(callBotRpcMock).toHaveBeenCalledWith(BOT_LOCAL, 'bots.items.owner.reassign', {
        botId: BOT_LOCAL.id,
        item: 'item-1',
        assignee: { kind: 'bot', botId: BOT_OTHER.id }
      })
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })
})
