import React, { useEffect, useState } from 'react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { TaskProvider } from '../../../../shared/work-items/task-providers'
import { BotTasksPage } from './bot-tasks/BotTasksPage'
import { ExternalTrackersTaskPage } from './ExternalTrackersTaskPage'

function hasExplicitTrackerIntent(
  data: {
    taskSource?: TaskProvider
    openGitHubWorkItem?: unknown
    openGitLabWorkItem?: unknown
    openLinearIssue?: unknown
    openJiraIssue?: unknown
  } | null
): boolean {
  if (!data) {
    return false
  }
  return Boolean(
    data.taskSource ||
    data.openGitHubWorkItem ||
    data.openGitLabWorkItem ||
    data.openLinearIssue ||
    data.openJiraIssue
  )
}

export default function TaskPage(): React.JSX.Element {
  const taskPageData = useAppStoreKey('taskPageData')
  const explicitTracker = hasExplicitTrackerIntent(taskPageData)
  const [mode, setMode] = useState<'bots' | 'trackers'>(() =>
    explicitTracker ? 'trackers' : 'bots'
  )

  useEffect(() => {
    setMode(explicitTracker ? 'trackers' : 'bots')
  }, [explicitTracker, taskPageData])

  if (mode === 'bots') {
    return (
      <BotTasksPage
        onOpenTracker={(provider) => {
          setMode('trackers')
          appStoreActions.openTaskPage({ taskSource: provider }, { recordTasksInteraction: false })
        }}
      />
    )
  }

  return <ExternalTrackersTaskPage />
}
