import { useConfirmTap } from '../../hooks/useConfirmTap';
import { useVaultActions } from '../../hooks/useVaultActions';
import { summary, TYPES, typeOf } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { ChoiceRow } from '../common/ChoiceRow';
import { DialogHeader, Modal } from '../common/Modal';

/** One item's folder, archive and delete. */
export function ItemSettingsDialog({ itemId }: { itemId: string }) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const removal = useConfirmTap();
  const item = ui.entries.find(e => e.id === itemId);
  if (!item) return null;

  const type = typeOf(item);
  const detail = type === 'login' && item.user ? `, ${item.user}` : type !== 'login' && type !== 'note' ? `, ${summary(item)}` : '';
  const subtitle = `${TYPES[type].label}${detail}${item.archived ? ', archived' : ''}`;

  return (
    <Modal id="iset" titleId="isetTitle" compact onClose={ui.closeDialog}>
      <DialogHeader titleId="isetTitle" title={item.subject.trim()} subtitleId="isetSub" subtitle={subtitle} closeId="closeIset" onClose={ui.closeDialog} />
      <div className="db">
        <h4 className="glabel">Organize</h4>
        <div className="flist" id="isetList">
          <ChoiceRow icon="folder" label={item.folder ? 'Move to another folder' : 'Move to folder'} value={item.folder || 'None'}
            onClick={() => ui.openDialog({ kind: 'moveFolder', ids: [item.id] })} />
          <ChoiceRow icon={item.archived ? 'restore' : 'archive'} label={item.archived ? 'Restore' : 'Archive'}
            onClick={() => { ui.closeDialog(); void actions.setArchived(item, !item.archived); }} />
        </div>
        <h4 className="glabel">Danger zone</h4>
        <div className="flist danger" id="isetDanger">
          <ChoiceRow icon="trash" danger armed={removal.armed} label={removal.armed ? 'Tap again to delete' : 'Delete'}
            onClick={() => removal.confirm(() => { ui.closeDialog(); void actions.deleteItem(item.id); })} />
        </div>
      </div>
    </Modal>
  );
}
