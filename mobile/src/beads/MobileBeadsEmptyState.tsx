import { CircleDot, FolderGit2, SearchX, Terminal } from 'lucide-react-native'
import type { BeadsRepoStatus, BeadTab } from '../../../src/shared/beads/beads-types'
import { MobileStateView } from '../components/feedback/MobileStateView'
import type { Translate } from '../i18n/mobile-i18n'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { beadTabLabel } from './beads-labels'

function emptyTabTitle(t: Translate, tab: BeadTab): string {
  switch (tab) {
    case 'ready':
      return t('beads.empty.noTabBeads.ready', 'No ready beads')
    case 'open':
      return t('beads.empty.noTabBeads.open', 'No open beads')
    case 'in_progress':
      return t('beads.empty.noTabBeads.inProgress', 'No in progress beads')
    case 'blocked':
      return t('beads.empty.noTabBeads.blocked', 'No blocked beads')
    case 'deferred':
      return t('beads.empty.noTabBeads.deferred', 'No deferred beads')
    case 'closed':
      return t('beads.empty.noTabBeads.closed', 'No closed beads')
    case 'all':
      return t('beads.empty.noTabBeads.all', 'No beads')
  }
}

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
  const t = useMobileTranslation()

  if (!hasRepos) {
    return (
      <MobileStateView
        icon={FolderGit2}
        title={t('beads.empty.noReposTitle', 'No repositories found')}
        message={t(
          'beads.empty.noReposMessage',
          'Add a repository or folder workspace on this computer to manage beads.'
        )}
        action={{ label: t('beads.actions.retry', 'Retry'), onPress: onRetry }}
      />
    )
  }

  if (status && !status.available) {
    return (
      <MobileStateView
        icon={Terminal}
        title={t('beads.empty.cliMissingTitle', 'bd CLI not installed')}
        message={
          status.error ??
          t(
            'beads.empty.cliMissingMessage',
            'The beads CLI (bd) was not found on this computer. Install bd and tap Retry.'
          )
        }
        action={{ label: t('beads.actions.retry', 'Retry'), onPress: onRetry }}
      />
    )
  }

  if (status && !status.initialized) {
    return (
      <MobileStateView
        icon={CircleDot}
        title={t('beads.empty.notInitializedTitle', 'Beads not initialized')}
        message={t(
          'beads.empty.notInitializedMessage',
          'Initialize beads in stealth mode to track tasks locally via .git/info/exclude without modifying tracked git files.'
        )}
        action={
          mutating
            ? null
            : {
                label: t('beads.empty.initializeStealth', 'Initialize beads (stealth)'),
                onPress: onRequestInitStealth
              }
        }
        secondaryAction={{ label: t('beads.actions.retry', 'Retry'), onPress: onRetry }}
      />
    )
  }

  if (searchQuery.trim().length > 0) {
    return (
      <MobileStateView
        icon={SearchX}
        title={t('beads.empty.noMatchesTitle', 'No matching beads')}
        message={t('beads.empty.noMatchesMessage', 'Nothing in {{tab}} matches "{{query}}".', {
          tab: beadTabLabel(t, activeTab),
          query: searchQuery.trim()
        })}
        action={{ label: t('beads.empty.clearSearch', 'Clear search'), onPress: onClearSearch }}
      />
    )
  }

  return (
    <MobileStateView
      icon={CircleDot}
      title={emptyTabTitle(t, activeTab)}
      message={t(
        'beads.empty.noBeadsMessage',
        'Create a new bead or switch tabs to browse other issues.'
      )}
      action={{ label: t('beads.actions.newBead', 'New bead'), onPress: onCreateBead }}
    />
  )
}
