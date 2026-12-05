import { useMemo, useState } from 'react'
import { parseExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { getPairedWebClientEnvironmentId } from '@/app-shell/platform/paired-web-client-host'
import { useTranslate } from '@/i18n/use-translate'
import { getResourceExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { useAppStore } from '@/store/index'
import { getIndexedWorktreeMap } from '@/store/slices/worktrees/listing/worktree-catalog-index'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { BeadsHostOption } from './beads-presentation'

export function useBeadsHostTarget() {
  const t = useTranslate()
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)
  const initialEnvId = useAppStore((s) => {
    if (s.activeWorktreeId) {
      const hostId = getResourceExecutionHostIdForWorktree(s, s.activeWorktreeId)
      const parsed = parseExecutionHostId(hostId)
      return parsed?.kind === 'runtime' ? parsed.environmentId : null
    }
    return getPairedWebClientEnvironmentId(s)
  })
  const activeRepoId = useAppStore((s) => {
    if (!s.activeWorktreeId) {
      return null
    }
    return getIndexedWorktreeMap(selectWorktreesByRepo(s)).get(s.activeWorktreeId)?.repoId ?? null
  })

  const [selectedHostKey, setSelectedHostKey] = useState<string>(() => initialEnvId ?? 'local')
  const hostOptions = useMemo<BeadsHostOption[]>(() => {
    const options: BeadsHostOption[] = [
      {
        key: 'local',
        label: t('beads.hosts.thisMachine', 'This machine'),
        environmentId: null
      }
    ]
    for (const env of runtimeEnvironments) {
      options.push({ key: env.id, label: env.name || env.id, environmentId: env.id })
    }
    return options
  }, [runtimeEnvironments, t])

  const runtimeTarget = useMemo<RuntimeClientTarget>(() => {
    const envId = selectedHostKey === 'local' ? null : selectedHostKey
    return runtimeTargetForOwnerEnvironment(envId)
  }, [selectedHostKey])

  return {
    activeRepoId,
    hostOptions,
    selectedHostKey,
    setSelectedHostKey,
    runtimeTarget
  }
}
