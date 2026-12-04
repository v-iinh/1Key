import { useConfirmTap } from '../../hooks/useConfirmTap';
import { useVaultActions } from '../../hooks/useVaultActions';
import { folderOf, folderStats } from '../../lib/filters';
import { plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { ChoiceRow } from '../common/ChoiceRow';
import { DialogHeader, Modal } from '../common/Modal';

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Everything you can do with the folder you're looking at. */
export function FolderSettingsDialog() {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const removal = useConfirmTap();
  const folder = folderOf(ui.view);
  if (!folder) return null;

  const { active, archived, all } = folderStats(ui.entries, folder);
  const others = ui.folders.filter(f => f !== folder);
  const info = `Folder, ${[plural(active.length, 'item', 'items'), archived.length ? `${archived.length} archived` : ''].filter(Boolean).join(', ')}`;

  return (
    <Modal id="fset" titleId="fsetTitle" compact onClose={ui.closeDialog}>
      <DialogHeader titleId="fsetTitle" title={folder} subtitleId="fsetInfo" subtitle={info} closeId="closeFset" onClose={ui.closeDialog} />
      <div className="db">
        <h4 className="glabel">Organize</h4>
        <div className="flist" id="fsetList">
          <ChoiceRow icon="edit" label="Rename" value={folder} onClick={() => ui.openDialog({ kind: 'renameFolder' })} />
          <ChoiceRow icon="folder" label="Merge into another folder" disabled={!others.length}
            value={others.length ? plural(others.length, 'folder', 'folders') : 'No other folders'}
            onClick={() => ui.openDialog({ kind: 'mergeFolders' })} />
          <ChoiceRow icon="download" label="Export this folder" value="CSV" onClick={() => actions.exportItems(all, `-${slug(folder)}`)} />
        </div>
        <h4 className={archived.length ? 'glabel' : 'glabel hidden'} id="fsetItemsLabel">Items</h4>
        <div className="flist" id="fsetItems">
          {archived.length > 0 && (
            <ChoiceRow icon="restore" label="Restore archived items" value={String(archived.length)} onClick={() => void actions.restoreFolderArchived(folder)} />
          )}
        </div>
        <h4 className="glabel">Danger zone</h4>
        <div className="flist danger" id="fsetDanger">
          <ChoiceRow icon="folderOut" danger armed={removal.armed} label={removal.armed ? 'Tap again to delete the folder' : 'Delete folder'}
            onClick={() => removal.confirm(() => actions.deleteFolder(folder))} />
        </div>
      </div>
    </Modal>
  );
}
