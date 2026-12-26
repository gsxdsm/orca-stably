import type { WorkspaceSortBy } from '../../../../src/shared/workspace-view/workspace-view-options'
import type { Worktree } from './workspace-list-types'

export const isFolderWorkspace = (row: Worktree): boolean =>
  row.workspaceKind === 'folder-workspace'

// Like desktop, a lane lists its folder workspaces after its worktrees, unless Recent mixes them by activity.
export function withFolderWorkspacesLast(
  worktrees: readonly Worktree[],
  sortMode?: WorkspaceSortBy
): readonly Worktree[] {
  if (sortMode === 'recent' || !worktrees.some(isFolderWorkspace)) {
    return worktrees
  }
  return [
    ...worktrees.filter((row) => !isFolderWorkspace(row)),
    ...worktrees.filter(isFolderWorkspace)
  ]
}
