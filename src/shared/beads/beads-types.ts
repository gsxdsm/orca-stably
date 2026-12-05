export const BEAD_STATUSES = ['open', 'in_progress', 'blocked', 'deferred', 'closed'] as const
export type BeadStatus = (typeof BEAD_STATUSES)[number]

export const BEAD_TYPES = ['task', 'bug', 'feature', 'epic', 'chore'] as const
export type BeadType = (typeof BEAD_TYPES)[number]

export const BEAD_PRIORITIES = [0, 1, 2, 3, 4] as const
export type BeadPriority = (typeof BEAD_PRIORITIES)[number]

export const BEAD_TABS = [
  'ready',
  'open',
  'in_progress',
  'blocked',
  'deferred',
  'closed',
  'all'
] as const
export type BeadTab = (typeof BEAD_TABS)[number]

export const BEAD_DEPENDENCY_TYPES = ['blocks', 'parent-child', 'related'] as const
export type BeadDependencyType = (typeof BEAD_DEPENDENCY_TYPES)[number]

export type BeadDependencyRef = {
  id: string
  title: string
  status: string
  priority: BeadPriority
  issueType: string
  dependencyType: string
}

export type BeadComment = {
  id: string
  issueId: string
  author: string
  text: string
  createdAt: string
}

export type BeadHistoryEntry = {
  commitHash: string
  committer: string
  commitDate: string
  title: string
  status: string
  priority: BeadPriority
  issueType: string
  assignee: string | null
  description: string
}

export type BeadSummary = {
  id: string
  title: string
  description: string
  status: string
  priority: BeadPriority
  issueType: string
  assignee: string | null
  owner: string | null
  labels: string[]
  parent: string | null
  createdAt: string
  updatedAt: string
  startedAt: string | null
  closedAt: string | null
  closeReason: string | null
  dependencyCount: number
  dependentCount: number
  commentCount: number
}

export type BeadDetail = BeadSummary & {
  notes: string
  dependencies: BeadDependencyRef[]
  dependents: BeadDependencyRef[]
  comments: BeadComment[]
  history?: BeadHistoryEntry[]
}

export type BeadStatusSummary = {
  total: number
  open: number
  inProgress: number
  blocked: number
  deferred: number
  closed: number
  ready: number
}

export type BeadsRepoEntry = {
  repoId: string
  name: string
  path: string
  isFolder: boolean
  hasBeads: boolean
}

export type BeadsRepoStatus = {
  available: boolean
  version: string | null
  initialized: boolean
  prefix: string | null
  databasePath: string | null
  repoPath: string
  summary: BeadStatusSummary | null
  error?: string
}

export type BeadsListResult = {
  items: BeadSummary[]
  status: BeadsRepoStatus
}

export type BeadsListFilter = {
  status?: BeadStatus | 'all'
  type?: string
  priority?: BeadPriority
  assignee?: string
  label?: string
  parent?: string
  search?: string
  limit?: number
}

export type BeadsReadyFilter = {
  type?: string
  priority?: BeadPriority
  assignee?: string
  label?: string
  limit?: number
}

export type BeadsInitOptions = {
  stealth?: boolean
  prefix?: string
}

export type BeadsCreateInput = {
  title: string
  description?: string
  type?: string
  priority?: BeadPriority
  assignee?: string
  labels?: string[]
  parent?: string
  blocks?: string[]
  blockedBy?: string[]
}

export type BeadsUpdateInput = {
  id: string
  title?: string
  description?: string
  notes?: string
  status?: BeadStatus
  priority?: BeadPriority
  type?: string
  assignee?: string
  addLabels?: string[]
  removeLabels?: string[]
}

export type BeadsDepResult = {
  issueId: string
  dependsOnId: string
  status: 'added' | 'removed'
  type?: string
}
