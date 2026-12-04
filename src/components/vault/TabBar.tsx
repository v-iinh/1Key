import { lockNow } from '../../hooks/useSession';
import { folderOf } from '../../lib/filters';
import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';

/** The docked bottom bar on phones. */
export function TabBar() {
  const ui = useVaultUI();
  const current = (on: boolean) => (on ? ('page' as const) : undefined);
  return (
    <nav className="tabbar" aria-label="Vault">
      <button className="tab" type="button" data-view="all" aria-current={current(ui.view === 'all')} onClick={() => ui.setView('all')}>
        <Icon name="gridRounded" />Vault
      </button>
      <button className="tab" type="button" data-view="archived" aria-current={current(ui.view === 'archived')} onClick={() => ui.setView('archived')}>
        <Icon name="archive" w={1.8} />Archived
      </button>
      <button className="tab add" type="button" id="addBtnM" aria-label="Add item" onClick={() => ui.openDialog({ kind: 'item' })}>
        <Icon name="plus" />
      </button>
      <button className="tab" type="button" id="foldersBtnM" aria-current={current(!!folderOf(ui.view) || ui.view === 'trash')} onClick={() => ui.openDialog({ kind: 'folders' })}>
        <Icon name="folder" w={1.8} />Folders
      </button>
      <button className="tab" type="button" id="lockNowM" onClick={lockNow}>
        <Icon name="lock" w={1.8} />Lock
      </button>
    </nav>
  );
}
