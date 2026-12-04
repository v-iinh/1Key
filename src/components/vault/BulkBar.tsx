import { useEffect } from 'react';
import { useConfirmTap } from '../../hooks/useConfirmTap';
import { useVaultActions } from '../../hooks/useVaultActions';
import { isArchivedMode } from '../../lib/filters';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';

/** Select mode's actions for the picked items. */
export function BulkBar() {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const removal = useConfirmTap();
  const count = ui.picked.size;
  const visibleIds = ui.groups.flatMap(g => g.accts.map(a => a.id));
  const everything = count > 0 && count === visibleIds.length;
  const restore = isArchivedMode(ui.view, ui.filters);
  const inTrash = ui.view === 'trash';
  const { reset } = removal;

  // Leaving select mode or emptying the selection disarms Delete.
  useEffect(() => {
    if (!count || !ui.selecting) reset();
  }, [count, ui.selecting, reset]);

  const toggleAll = () => ui.setPicked(everything ? new Set() : new Set(visibleIds));

  return (
    <div className={ui.selecting ? 'bulkbar' : 'bulkbar hidden'} id="bulkbar" role="toolbar" aria-label="Selected items">
      <span className="bulk-n" id="bulkCount" aria-live="polite">{count} selected</span>
      <Button variant="ghost sm" id="bulkAll" aria-label="Select all" icon={everything ? 'xcircle' : 'selectAll'} onClick={toggleAll}>
        {everything ? 'Select none' : 'Select all'}
      </Button>
      {inTrash ? (
        <>
          <Button variant="ghost sm" id="bulkRestore" aria-label="Restore" icon="restore" disabled={!count}
            onClick={() => void actions.restoreFromTrash(new Set(ui.picked))}>
            Restore
          </Button>
          <Button variant="danger sm" className={removal.armed ? 'sure' : undefined} id="bulkDelete" aria-label="Delete forever" icon="trash" disabled={!count}
            onClick={() => removal.confirm(() => actions.deleteForever(new Set(ui.picked)), { autoReset: false })}>
            {removal.armed ? `Delete ${count} for good?` : 'Delete forever'}
          </Button>
        </>
      ) : (
        <>
          <Button variant="ghost sm" id="bulkFolder" aria-label="Move to folder" icon="folder" disabled={!count}
            onClick={() => count && ui.openDialog({ kind: 'moveFolder', ids: [...ui.picked] })}>
            Folder
          </Button>
          <Button variant="ghost sm" id="bulkArchive" aria-label={restore ? 'Restore' : 'Archive'} icon={restore ? 'restore' : 'archive'} disabled={!count}
            onClick={() => void actions.archivePicked()}>
            {restore ? 'Restore' : 'Archive'}
          </Button>
          <Button variant="danger sm" className={removal.armed ? 'sure' : undefined} id="bulkDelete" aria-label="Delete" icon="trash" disabled={!count}
            onClick={() => removal.confirm(actions.deletePicked, { autoReset: false })}>
            {removal.armed ? `Move ${count} to Trash?` : 'Delete'}
          </Button>
        </>
      )}
      <Button variant="sm" id="bulkDone" aria-label="Done" icon="check" onClick={() => ui.setSelecting(false)}>Done</Button>
    </div>
  );
}
