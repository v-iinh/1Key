import { useVaultUI } from '../../state/vaultUI';
import { DatabaseDialog } from './DatabaseDialog';
import { FolderSettingsDialog } from './FolderSettingsDialog';
import { FoldersSheet } from './FoldersSheet';
import { ItemFormDialog } from './ItemFormDialog';
import { ItemSettingsDialog } from './ItemSettingsDialog';
import { LookDialog } from './LookDialog';
import { MergeFoldersDialog } from './MergeFoldersDialog';
import { MoveFolderDialog } from './MoveFolderDialog';
import { NotificationsDialog } from './NotificationsDialog';
import { RenameFolderDialog } from './RenameFolderDialog';

/** Renders whichever dialog is open. Each dialog is shown while mounted. */
export function DialogHost() {
  const { dialog } = useVaultUI();
  if (!dialog) return null;
  switch (dialog.kind) {
    case 'item': return <ItemFormDialog editing={dialog.editing} subject={dialog.subject} type={dialog.type} />;
    case 'look': return <LookDialog groupKey={dialog.groupKey} />;
    case 'itemSettings': return <ItemSettingsDialog itemId={dialog.itemId} />;
    case 'moveFolder': return <MoveFolderDialog ids={dialog.ids} />;
    case 'folderSettings': return <FolderSettingsDialog />;
    case 'renameFolder': return <RenameFolderDialog />;
    case 'mergeFolders': return <MergeFoldersDialog />;
    case 'folders': return <FoldersSheet />;
    case 'notifications': return <NotificationsDialog />;
    case 'database': return <DatabaseDialog />;
  }
}
