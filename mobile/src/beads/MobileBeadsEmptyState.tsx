import { CircleDot, FolderGit2, SearchX, Terminal } from 'lucide-react-native'
import type { BeadsRepoStatus, BeadTab } from '../../../src/shared/beads/beads-types'
import { BEAD_TAB_LABELS } from '../../../src/shared/beads/beads-display'
import { MobileStateView } from '../components/feedback/MobileStateView'

type MobileBeadsEmptyStateProps = {
  hasRepos: boolean
  status: BeadsRepoStatus | null
  activeTab: BeadTab
  searchQuery: string
  mutating: boolean
  onRetry: () => void
  onRequestInitStealth: () => void
  onClearSearch: () => void
  onCreateBead: () => void
}

export function MobileBeadsEmptyState({
  hasRepos,
  status,
  activeTab,
  searchQuery,
  mutating,
  onRetry,
  onRequestInitStealth,
  onClearSearch,
  onCreateBead
}: MobileBeadsEmptyStateProps) {
  if (!hasRepos) {
    return (
      <MobileStateView
        icon={FolderGit2}
        title="No repositories found"
        message="Add a repository or folder workspace on this computer to manage beads."
        action={{ label: 'Retry', onPress: onRetry }}
      />
    )
  }

  if (status && !status.available) {
    return (
      <MobileStateView
        icon={Terminal}
        title="bd CLI not installed"
        message={
          status.error ??
          'The beads CLI (bd) was not found on this computer. Install bd and tap Retry.'
        }
        action={{ label: 'Retry', onPress: onRetry }}
      />
    )
  }

  if (status && !status.initialized) {
    return (
      <MobileStateView
        icon={CircleDot}
        title="Beads not initialized"
        message="Initialize beads in stealth mode to track tasks locally via .git/info/exclude without modifying tracked git files."
        action={
          mutating ? null : { label: 'Initialize beads (stealth)', onPress: onRequestInitStealth }
        }
        secondaryAction={{ label: 'Retry', onPress: onRetry }}
      />
    )
  }

  if (searchQuery.trim().length > 0) {
    return (
      <MobileStateView
        icon={SearchX}
        title="No matching beads"
        message={`Nothing in ${BEAD_TAB_LABELS[activeTab]} matches "${searchQuery.trim()}".`}
        action={{ label: 'Clear search', onPress: onClearSearch }}
      />
    )
  }

  return (
    <MobileStateView
      icon={CircleDot}
      title={`No ${BEAD_TAB_LABELS[activeTab].toLowerCase()} beads`}
      message="Create a new bead or switch tabs to browse other issues."
      action={{ label: 'New bead', onPress: onCreateBead }}
    />
  )
}
