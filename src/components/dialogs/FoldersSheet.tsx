import { folderOf } from '../../lib/filters';
import { plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { ChoiceRow } from '../common/ChoiceRow';
import { DialogHeader, Modal } from '../common/Modal';

/** Phones: the Folders tab lists your folders. */
export function FoldersSheet() {
  const ui = useVaultUI();
  const current = folderOf(ui.view);
  const count = ui.folders.length;
  return (
    <Modal id="foldersSheet" titleId="foldersTitle" compact onClose={ui.closeDialog}>
      <DialogHeader titleId="foldersTitle" title="Folders" subtitleId="foldersSub" subtitle={count ? plural(count, 'folder', 'folders') : ''} closeId="closeFolders" onClose={ui.closeDialog} />
      <div className="db">
        <div className="flist" id="foldersList">
          {ui.folders.map(folder => (
            <ChoiceRow key={folder} icon="folder" label={folder}
              value={String(ui.entries.filter(e => !e.archived && e.folder === folder).length)}
              aria-current={folder === current ? 'true' : undefined}
              onClick={() => { ui.closeDialog(); ui.setView(`folder:${folder}`); }} />
          ))}
          {!count && <p className="hint">No folders yet. Choose Select, pick some items, then Folder.</p>}
        </div>
      </div>
    </Modal>
  );
}
