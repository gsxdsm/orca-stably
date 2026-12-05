import type {
  BeadDetail,
  BeadsCreateInput,
  BeadsUpdateInput
} from '../../../src/shared/beads/beads-types'
import { ConfirmModal } from '../components/sheets/ConfirmModal'
import { PickerModal, type PickerOption } from '../components/sheets/PickerModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { MobileBeadCloseModal } from './MobileBeadCloseModal'
import { MobileBeadCreateModal } from './MobileBeadCreateModal'
import { MobileBeadEditModal } from './MobileBeadEditModal'

type MobileBeadsSheetsProps = {
  hostName: string
  repoCount: number
  repoOptions: PickerOption<string>[]
  selectedRepoId: string | null
  selectedBeadId: string | null
  selectedBeadDetail: BeadDetail | null
  repoPickerOpen: boolean
  initConfirmOpen: boolean
  createOpen: boolean
  editOpen: boolean
  closeOpen: boolean
  onCloseRepoPicker: () => void
  onSelectRepo: (repoId: string) => void
  onConfirmInitStealth: () => void
  onCancelInitConfirm: () => void
  onCloseCreate: () => void
  onCreateBead: (input: BeadsCreateInput) => Promise<void>
  onCloseEdit: () => void
  onSaveBead: (input: BeadsUpdateInput) => Promise<void>
  onCloseCloseModal: () => void
  onConfirmCloseBead: (reason?: string) => Promise<void>
}

export function MobileBeadsSheets({
  hostName,
  repoCount,
  repoOptions,
  selectedRepoId,
  selectedBeadId,
  selectedBeadDetail,
  repoPickerOpen,
  initConfirmOpen,
  createOpen,
  editOpen,
  closeOpen,
  onCloseRepoPicker,
  onSelectRepo,
  onConfirmInitStealth,
  onCancelInitConfirm,
  onCloseCreate,
  onCreateBead,
  onCloseEdit,
  onSaveBead,
  onCloseCloseModal,
  onConfirmCloseBead
}: MobileBeadsSheetsProps) {
  const t = useMobileTranslation()

  return (
    <>
      <PickerModal
        visible={repoPickerOpen}
        title={t('beads.screen.repositoryPickerTitle', 'Repository')}
        subtitle={hostName || undefined}
        options={repoOptions}
        selected={selectedRepoId ?? ''}
        searchable={repoCount > 6}
        onSelect={onSelectRepo}
        onClose={onCloseRepoPicker}
      />

      <ConfirmModal
        visible={initConfirmOpen}
        title={t('beads.initConfirm.title', 'Initialize beads (stealth)')}
        message={t(
          'beads.initConfirm.message',
          'This runs `bd init --stealth` in the selected repository and adds `.beads` to local `.git/info/exclude` without modifying tracked git files.'
        )}
        confirmLabel={t('beads.initConfirm.confirm', 'Initialize')}
        onConfirm={onConfirmInitStealth}
        onCancel={onCancelInitConfirm}
      />

      <MobileBeadCreateModal visible={createOpen} onClose={onCloseCreate} onCreate={onCreateBead} />

      <MobileBeadEditModal
        visible={editOpen}
        bead={selectedBeadDetail}
        onClose={onCloseEdit}
        onSave={onSaveBead}
      />

      <MobileBeadCloseModal
        visible={closeOpen}
        beadId={selectedBeadId}
        onClose={onCloseCloseModal}
        onConfirmClose={onConfirmCloseBead}
      />
    </>
  )
}
