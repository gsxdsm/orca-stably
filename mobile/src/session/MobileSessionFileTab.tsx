import type { useWorkspaceExecutionHost } from '../navigation/workspace-execution-host'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import type { MobileSessionGroups } from './mobile-session-groups'
import { FileReader } from '../files/session-documents/MobileSessionFileReader'
import { workspaceDraftRowKey } from '../drafts/durable-draft-rows'

export type MobileSessionFileTabController = Pick<
  MobileSessionGroups,
  'route' | 'connection' | 'documents' | 'documentReaders' | 'diffNotes' | 'diffNoteActions'
>

export function MobileSessionFileTab({
  controller,
  tab,
  executionHost,
  keyboardLift = 0
}: {
  controller: MobileSessionFileTabController
  tab: NonNullable<MobileSessionGroups['bulkClose']['activeFileTab']>
  executionHost: ReturnType<typeof useWorkspaceExecutionHost>
  keyboardLift?: number
}) {
  const t = useMobileTranslation()
  const { hostId, worktreeId } = controller.route
  const { client } = controller.connection
  const { diffComments, diffCommentBusy } = controller.diffNotes
  const {
    sendingDiffCommentIds,
    addDiffCommentForFile,
    deleteDiffCommentForFile,
    copyDiffCommentsToClipboard,
    sendDiffCommentsToAgent
  } = controller.diffNoteActions
  // Review notes are for working-tree diffs only.
  const fileTabTakesNotes = tab.diffSource === 'staged' || tab.diffSource === 'unstaged'
  return (
    <FileReader
      documentId={JSON.stringify([hostId, executionHost, worktreeId, tab.id])}
      client={client}
      worktreeId={worktreeId}
      doc={controller.documents.fileDocs.get(tab.id)}
      title={tab.title || t('session.activeContent.fileTitle', 'File')}
      relativePath={tab.relativePath}
      language={tab.language}
      noteDraftKey={
        fileTabTakesNotes
          ? workspaceDraftRowKey(
              'fileNote',
              { hostId, executionHost, worktreeId },
              tab.relativePath
            )
          : undefined
      }
      diffCommentActions={
        fileTabTakesNotes
          ? {
              comments: diffComments,
              sendingCommentIds: sendingDiffCommentIds,
              busy: diffCommentBusy,
              readAgain: () => controller.documentReaders.readFileTab(tab),
              onAdd: addDiffCommentForFile,
              onDelete: deleteDiffCommentForFile,
              onCopyAll: copyDiffCommentsToClipboard,
              onSendAll: sendDiffCommentsToAgent
            }
          : undefined
      }
      keyboardLift={keyboardLift}
    />
  )
}
