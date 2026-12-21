// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  BOT_TASKS_LIST_DEFAULT_WIDTH,
  BOT_TASKS_LIST_KEYBOARD_LARGE_STEP,
  BOT_TASKS_LIST_KEYBOARD_STEP,
  BOT_TASKS_LIST_MAX_WIDTH,
  BOT_TASKS_LIST_MIN_WIDTH,
  BOT_TASKS_LIST_STORAGE_KEY,
  clampBotTasksListWidth,
  computeBotTasksListMaxWidth,
  parseStoredBotTasksListWidth
} from './bot-tasks-list-resize'
import { BotTasksSplitPane } from './BotTasksSplitPane'

describe('bot-tasks-list-resize helpers', () => {
  it('clamps widths against static and container-aware bounds', () => {
    expect(computeBotTasksListMaxWidth(null)).toBe(BOT_TASKS_LIST_MAX_WIDTH)
    expect(computeBotTasksListMaxWidth(1200)).toBe(BOT_TASKS_LIST_MAX_WIDTH)
    expect(computeBotTasksListMaxWidth(800)).toBe(480)
    expect(computeBotTasksListMaxWidth(500)).toBe(BOT_TASKS_LIST_MIN_WIDTH)

    expect(clampBotTasksListWidth(120)).toBe(BOT_TASKS_LIST_MIN_WIDTH)
    expect(clampBotTasksListWidth(950)).toBe(BOT_TASKS_LIST_MAX_WIDTH)
    expect(clampBotTasksListWidth(600, 800)).toBe(480)
    expect(clampBotTasksListWidth(Number.NaN)).toBe(BOT_TASKS_LIST_DEFAULT_WIDTH)
  })

  it('parses stored widths safely and clamps out-of-range values', () => {
    expect(parseStoredBotTasksListWidth(null)).toBe(BOT_TASKS_LIST_DEFAULT_WIDTH)
    expect(parseStoredBotTasksListWidth('')).toBe(BOT_TASKS_LIST_DEFAULT_WIDTH)
    expect(parseStoredBotTasksListWidth('not-a-number')).toBe(BOT_TASKS_LIST_DEFAULT_WIDTH)
    expect(parseStoredBotTasksListWidth('{}')).toBe(BOT_TASKS_LIST_DEFAULT_WIDTH)
    expect(parseStoredBotTasksListWidth('true')).toBe(BOT_TASKS_LIST_DEFAULT_WIDTH)
    expect(parseStoredBotTasksListWidth('520')).toBe(520)
    expect(parseStoredBotTasksListWidth('"520"')).toBe(520)
    expect(parseStoredBotTasksListWidth('100')).toBe(BOT_TASKS_LIST_MIN_WIDTH)
    expect(parseStoredBotTasksListWidth('1200')).toBe(BOT_TASKS_LIST_MAX_WIDTH)
  })
})

describe('BotTasksSplitPane', () => {
  afterEach(() => {
    cleanup()
    window.localStorage.clear()
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  })

  it('uses the default width and exposes accessible separator attributes', () => {
    render(<BotTasksSplitPane list={<div>Tasks</div>} detail={<div>Detail</div>} />)

    const listPane = screen.getByTestId('bot-tasks-list-pane')
    const separator = screen.getByRole('separator', { name: /Resize task list/i })

    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_DEFAULT_WIDTH}px`
    )
    expect(separator.getAttribute('aria-orientation')).toBe('vertical')
    expect(separator.getAttribute('aria-valuemin')).toBe(String(BOT_TASKS_LIST_MIN_WIDTH))
    expect(separator.getAttribute('aria-valuemax')).toBe(String(BOT_TASKS_LIST_MAX_WIDTH))
    expect(separator.getAttribute('aria-valuenow')).toBe(String(BOT_TASKS_LIST_DEFAULT_WIDTH))
  })

  it('resizes via pointer drag, clamps to min/max, and persists to localStorage', () => {
    render(<BotTasksSplitPane list={<div>Tasks</div>} detail={<div>Detail</div>} />)

    const listPane = screen.getByTestId('bot-tasks-list-pane')
    const separator = screen.getByTestId('bot-tasks-list-resize-handle')

    fireEvent.pointerDown(separator, { button: 0, clientX: 440 })
    expect(document.body.style.cursor).toBe('col-resize')
    expect(document.body.style.userSelect).toBe('none')

    fireEvent.pointerMove(window, { clientX: 560 })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe('560px')

    // Drag past max -> clamped to BOT_TASKS_LIST_MAX_WIDTH
    fireEvent.pointerMove(window, { clientX: 1200 })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_MAX_WIDTH}px`
    )

    fireEvent.pointerUp(window, { clientX: 580 })
    expect(document.body.style.cursor).toBe('')
    expect(document.body.style.userSelect).toBe('')
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe('580px')
    expect(window.localStorage.getItem(BOT_TASKS_LIST_STORAGE_KEY)).toBe('580')

    // Drag below min -> clamped to BOT_TASKS_LIST_MIN_WIDTH
    fireEvent.pointerDown(separator, { button: 0, clientX: 580 })
    fireEvent.pointerUp(window, { clientX: 50 })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_MIN_WIDTH}px`
    )
    expect(window.localStorage.getItem(BOT_TASKS_LIST_STORAGE_KEY)).toBe(
      String(BOT_TASKS_LIST_MIN_WIDTH)
    )
  })

  it('resets to default width on double-click and restores persisted width on remount', () => {
    window.localStorage.setItem(BOT_TASKS_LIST_STORAGE_KEY, '540')

    const { unmount } = render(
      <BotTasksSplitPane list={<div>Tasks</div>} detail={<div>Detail</div>} />
    )
    const listPane = screen.getByTestId('bot-tasks-list-pane')
    const separator = screen.getByTestId('bot-tasks-list-resize-handle')

    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe('540px')

    fireEvent.doubleClick(separator)
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_DEFAULT_WIDTH}px`
    )
    expect(window.localStorage.getItem(BOT_TASKS_LIST_STORAGE_KEY)).toBe(
      String(BOT_TASKS_LIST_DEFAULT_WIDTH)
    )

    // Keyboard adjustments persist across remount
    fireEvent.keyDown(separator, { key: 'ArrowRight' })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_DEFAULT_WIDTH + BOT_TASKS_LIST_KEYBOARD_STEP}px`
    )
    fireEvent.keyDown(separator, { key: 'ArrowRight', shiftKey: true })
    const expectedWidth =
      BOT_TASKS_LIST_DEFAULT_WIDTH +
      BOT_TASKS_LIST_KEYBOARD_STEP +
      BOT_TASKS_LIST_KEYBOARD_LARGE_STEP
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(`${expectedWidth}px`)

    unmount()
    render(<BotTasksSplitPane list={<div>Tasks</div>} detail={<div>Detail</div>} />)
    expect(
      screen.getByTestId('bot-tasks-list-pane').style.getPropertyValue('--bot-tasks-list-width')
    ).toBe(`${expectedWidth}px`)
  })

  it('supports ArrowLeft, Home, and End keyboard controls', () => {
    render(<BotTasksSplitPane list={<div>Tasks</div>} detail={<div>Detail</div>} />)
    const listPane = screen.getByTestId('bot-tasks-list-pane')
    const separator = screen.getByTestId('bot-tasks-list-resize-handle')

    fireEvent.keyDown(separator, { key: 'ArrowLeft' })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_DEFAULT_WIDTH - BOT_TASKS_LIST_KEYBOARD_STEP}px`
    )

    fireEvent.keyDown(separator, { key: 'Home' })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_MIN_WIDTH}px`
    )

    fireEvent.keyDown(separator, { key: 'End' })
    expect(listPane.style.getPropertyValue('--bot-tasks-list-width')).toBe(
      `${BOT_TASKS_LIST_MAX_WIDTH}px`
    )
  })
})
