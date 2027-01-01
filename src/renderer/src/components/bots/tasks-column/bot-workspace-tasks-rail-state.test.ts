// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  resetBotWorkspaceTasksOpenForTests,
  setBotWorkspaceTasksOpen,
  toggleBotWorkspaceTasksOpen
} from './bot-workspace-tasks-rail-state'

describe('bot-workspace-tasks-rail-state', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetBotWorkspaceTasksOpenForTests()
  })

  it('persists open/closed state to localStorage when toggled from the far-right rail', () => {
    toggleBotWorkspaceTasksOpen()
    expect(window.localStorage.getItem('orca.botWorkspace.tasksColumnOpen')).toBe('0')

    toggleBotWorkspaceTasksOpen()
    expect(window.localStorage.getItem('orca.botWorkspace.tasksColumnOpen')).toBe('1')

    setBotWorkspaceTasksOpen(false)
    expect(window.localStorage.getItem('orca.botWorkspace.tasksColumnOpen')).toBe('0')
  })
})
