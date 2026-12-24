/* eslint-disable max-lines -- Why: the fork's additions sit beside upstream's in this owner after the upstream merge. */
import type { NativeChatTaskSeedList } from '../native-chat-claude-task-updates'

export type NativeChatTaskStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'skipped'
  | 'failed'
  | 'cancelled'
export type NativeChatTask = {
  content: string
  status: NativeChatTaskStatus
  activeForm?: string
}
export type NativeChatTaskList = {
  tasks: NativeChatTask[]
  explanation?: string
  planId?: string
}
export type NativeChatTaskChange = {
  kind:
    | 'added'
    | 'removed'
    | 'started'
    | 'completed'
    | 'skipped'
    | 'failed'
    | 'pending'
    | 'cancelled'
    | 'updated'
  task: NativeChatTask
}
export type NativeChatTaskListTool = 'todowrite' | 'update_plan'

export type NativeChatTaskListEdit = {
  id: string
  content?: string
  status?: NativeChatTaskStatus
  activeForm?: string
}

export type NativeChatTaskListCall =
  | { mode: 'replace'; list: NativeChatTaskSeedList }
  | { mode: 'merge'; edits: NativeChatTaskListEdit[] }

type TaskListFormat =
  | { tool: 'todowrite'; entries: 'todos'; label: 'content' }
  | { tool: 'update_plan'; entries: 'plan'; label: 'step' }
  | { tool: 'update_plan'; entries: 'steps'; label: 'title' }

const TASK_LIST_FORMATS = new Map<string, TaskListFormat>([
  ['todowrite', { tool: 'todowrite', entries: 'todos', label: 'content' }],
  ['writetodos', { tool: 'todowrite', entries: 'todos', label: 'content' }],
  ['updateplan', { tool: 'update_plan', entries: 'plan', label: 'step' }],
  ['updatesteps', { tool: 'update_plan', entries: 'steps', label: 'title' }]
])

const taskListFormat = (name: string): TaskListFormat | null =>
  TASK_LIST_FORMATS.get(name.trim().toLowerCase().replace(/[_-]/g, '')) ?? null

export function nativeChatTaskListTool(name: string): NativeChatTaskListTool | null {
  return taskListFormat(name)?.tool ?? null
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function nonemptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function parsed(input: unknown): unknown {
  if (typeof input !== 'string') {
    return input
  }
  try {
    return JSON.parse(input)
  } catch {
    return null
  }
}

function taskId(value: unknown): string | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : nonemptyString(value)
}

function taskText(item: Record<string, unknown>, format: TaskListFormat): string | undefined {
  return format.tool === 'todowrite'
    ? (nonemptyString(item.content) ?? nonemptyString(item.description))
    : nonemptyString(item[format.label])
}

function parseTaskStatus(status: unknown, format: TaskListFormat): NativeChatTaskStatus {
  if (format.entries === 'steps') {
    if (status === 'done') {
      return 'completed'
    }
    if (status === 'skipped' || status === 'failed') {
      return status
    }
  }
  return nativeChatTaskStatus(status, format.tool)
}

function parseTaskStatus(status: unknown, format: TaskListFormat): NativeChatTaskStatus {
  if (status === 'in_progress' || (format.tool === 'update_plan' && status === 'inProgress')) {
    return 'in_progress'
  }
  if (status === 'completed' || (format.entries === 'steps' && status === 'done')) {
    return 'completed'
  }
  if (format.entries === 'steps' && (status === 'skipped' || status === 'failed')) {
    return status
  }
  if (status === 'cancelled' || status === 'canceled') {
    return 'cancelled'
  }
  return 'pending'
}

/** Grok's schema defaults `merge` to true. Claude, OpenCode, and Gemini omit it and replace. */
function mergesById(name: string, value: Record<string, unknown>): boolean {
  return (
    value.merge === true ||
    (value.merge !== false && name.trim().toLowerCase().replace(/-/g, '') === 'todo_write')
  )
}

function replaceCall(
  value: Record<string, unknown>,
  format: TaskListFormat
): NativeChatTaskListCall | null {
  let entries: unknown = value[format.entries]
  // Antigravity transcripts can store `steps` as JSON-encoded text.
  if (format.entries === 'steps' && typeof entries === 'string') {
    entries = parsed(entries)
  }
  if (!Array.isArray(entries)) {
    return null
  }
  const tasks: NativeChatTaskSeedList['tasks'] = []
  for (const entry of entries) {
    const item = record(entry)
    const content = item ? taskText(item, format) : undefined
    if (!item || !content) {
      continue
    }
    const id = taskId(item.id)
    const activeForm = format.tool === 'todowrite' ? nonemptyString(item.activeForm) : undefined
    tasks.push({
      ...(id ? { id } : {}),
      content,
      status: parseTaskStatus(item.status, format),
      ...(activeForm ? { activeForm } : {})
    })
  }
  if (entries.length > 0 && tasks.length === 0) {
    return null
  }
  const explanation = format.tool === 'update_plan' ? nonemptyString(value.explanation) : undefined
  const planId = format.entries === 'steps' ? nonemptyString(value.planId) : undefined
  return {
    mode: 'replace',
    list: {
      tasks,
      ...(explanation ? { explanation } : {}),
      ...(planId ? { planId } : {})
    }
  }
}

function todoEdits(entries: readonly unknown[]): NativeChatTaskListEdit[] {
  const edits: NativeChatTaskListEdit[] = []
  for (const entry of entries) {
    const item = record(entry)
    const id = item ? taskId(item.id) : undefined
    if (!item || !id) {
      continue
    }
    const content = nonemptyString(item.content) ?? nonemptyString(item.description)
    const status =
      typeof item.status === 'string' ? nativeChatTaskStatus(item.status, 'todowrite') : undefined
    const activeForm = nonemptyString(item.activeForm)
    if (!content && !status && !activeForm) {
      continue
    }
    edits.push({
      id,
      ...(content ? { content } : {}),
      ...(status ? { status } : {}),
      ...(activeForm ? { activeForm } : {})
    })
  }
  return edits
}

export function readNativeChatTaskListCall(
  name: string,
  input: unknown
): NativeChatTaskListCall | null {
  const format = taskListFormat(name)
  const value = format ? record(parsed(input)) : null
  if (!format || !value) {
    return null
  }
  if (format.tool === 'update_plan' || !Array.isArray(value.todos) || !mergesById(name, value)) {
    return replaceCall(value, format)
  }
  const edits = todoEdits(value.todos)
  return edits.length > 0 ? { mode: 'merge', edits } : null
}

export function applyNativeChatTaskListCall(
  previous: NativeChatTaskSeedList | null,
  call: NativeChatTaskListCall
): NativeChatTaskSeedList | null {
  if (call.mode === 'replace') {
    return call.list
  }
  const tasks = previous?.tasks.map((task) => ({ ...task })) ?? []
  let changed = false
  for (const edit of call.edits) {
    const current = tasks.find((task) => task.id === edit.id)
    if (!current) {
      if (!edit.content) {
        continue
      }
      tasks.push({
        id: edit.id,
        content: edit.content,
        status: edit.status ?? 'pending',
        ...(edit.activeForm ? { activeForm: edit.activeForm } : {})
      })
      changed = true
      continue
    }
    if (edit.content && edit.content !== current.content) {
      current.content = edit.content
      changed = true
    }
    if (edit.status && edit.status !== current.status) {
      current.status = edit.status
      changed = true
    }
    if (edit.activeForm && edit.activeForm !== current.activeForm) {
      current.activeForm = edit.activeForm
      changed = true
    }
  }
  if (!changed) {
    return previous
  }
  return {
    tasks,
    ...(previous?.explanation ? { explanation: previous.explanation } : {}),
    ...(previous?.planId ? { planId: previous.planId } : {})
  }
}

export function normalizeNativeChatTaskList(
  name: string,
  input: unknown
): NativeChatTaskList | null {
  const call = readNativeChatTaskListCall(name, input)
  if (!call || call.mode !== 'replace') {
    return null
  }
  const { tasks, explanation, planId } = call.list
  return {
    tasks: tasks.map(({ id: _id, ...task }) => task),
    ...(explanation ? { explanation } : {}),
    ...(planId ? { planId } : {})
  }
}

/** Shared task copy for desktop translations and direct mobile rendering. */
export const NATIVE_CHAT_TASK_LIST_COPY = {
  title: 'Tasks',
  completed: 'Completed',
  inProgress: 'In progress',
  pending: 'Pending',
  skipped: 'Skipped',
  failed: 'Failed',
  cancelled: 'Cancelled',
  empty: 'No tasks',
  progress: '{{completed}} of {{total}} tasks completed',
  added: 'Added {{task}}',
  removed: 'Removed {{task}}',
  started: 'Started {{task}}',
  finished: 'Completed {{task}}',
  skippedTask: 'Skipped {{task}}',
  failedTask: 'Failed {{task}}',
  reset: 'Marked pending: {{task}}',
  updated: 'Updated {{task}}',
  cancelledTask: 'Cancelled {{task}}',
  unchanged: 'Tasks unchanged',
  showAll: 'Full task list'
} as const

export type NativeChatTaskChangeCopyKey =
  | 'added'
  | 'removed'
  | 'started'
  | 'finished'
  | 'skippedTask'
  | 'failedTask'
  | 'reset'
  | 'updated'
  | 'cancelledTask'

/** Which sentence a change reads as, and the task it names. */
export function nativeChatTaskChangeWords(change: NativeChatTaskChange): {
  key: NativeChatTaskChangeCopyKey
  task: string
} {
  switch (change.kind) {
    case 'added':
    case 'removed':
    case 'started':
      return { key: change.kind, task: change.task.content }
    case 'completed':
      return { key: 'finished', task: change.task.content }
    case 'skipped':
      return { key: 'skippedTask', task: change.task.content }
    case 'failed':
      return { key: 'failedTask', task: change.task.content }
    case 'pending':
      return { key: 'reset', task: change.task.content }
    case 'updated':
      return { key: 'updated', task: nativeChatTaskLabel(change.task) }
    case 'cancelled':
      return { key: 'cancelledTask', task: change.task.content }
  }
}

/** Known provider words. Anything else stays pending so a newer status is not dropped or marked done. */
export function nativeChatTaskStatus(
  status: unknown,
  tool?: NativeChatTaskListTool
): NativeChatTaskStatus {
  if (status === 'in_progress' || (tool === 'update_plan' && status === 'inProgress')) {
    return 'in_progress'
  }
  if (status === 'completed') {
    return 'completed'
  }
  if (status === 'cancelled' || status === 'canceled') {
    return 'cancelled'
  }
  return 'pending'
}

export function nativeChatCompletedTaskCount(list: NativeChatTaskList): number {
  return list.tasks.filter((task) => task.status === 'completed').length
}

/** Content plus occurrence is the only identity the providers give these entries. */
export function occurrenceKeyed<T>(
  items: readonly T[],
  content: (item: T) => string
): [T, string][] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const signature = content(item)
    const occurrence = seen.get(signature) ?? 0
    seen.set(signature, occurrence + 1)
    return [item, `${signature}:${occurrence}`]
  })
}

export function nativeChatTaskLabel(task: NativeChatTask): string {
  return task.status === 'in_progress' && task.activeForm ? task.activeForm : task.content
}

const STATUS_CHANGE_KIND: Record<NativeChatTaskStatus, NativeChatTaskChange['kind']> = {
  completed: 'completed',
  in_progress: 'started',
  skipped: 'skipped',
  failed: 'failed',
  cancelled: 'cancelled',
  pending: 'pending'
}

/** Content plus occurrence is the only identity the providers give these entries. */
export function diffNativeChatTaskLists(
  previous: NativeChatTaskList,
  current: NativeChatTaskList
): NativeChatTaskChange[] {
  const byContent = new Map<string, NativeChatTask[]>()
  for (const task of previous.tasks) {
    const matches = byContent.get(task.content)
    if (matches) {
      matches.push(task)
    } else {
      byContent.set(task.content, [task])
    }
  }
  const occurrences = new Map<string, number>()
  const consumed = new Set<NativeChatTask>()
  const changes: NativeChatTaskChange[] = []
  for (const task of current.tasks) {
    const occurrence = occurrences.get(task.content) ?? 0
    occurrences.set(task.content, occurrence + 1)
    const before = byContent.get(task.content)?.[occurrence]
    if (!before) {
      changes.push({ kind: 'added', task })
      continue
    }
    consumed.add(before)
    if (before.status !== task.status) {
      changes.push({ kind: STATUS_CHANGE_KIND[task.status], task })
    } else if (before.activeForm !== task.activeForm) {
      changes.push({ kind: 'updated', task })
    }
  }
  for (const task of previous.tasks) {
    if (!consumed.has(task)) {
      changes.push({ kind: 'removed', task })
    }
  }
  return changes
}
