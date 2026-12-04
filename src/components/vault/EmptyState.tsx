import { folderOf, hasAnyFilter, isArchivedMode } from '../../lib/filters';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { Icon, type IconName } from '../common/Icon';

/** What an empty page says, and the one action that helps. */
export function EmptyState() {
  const ui = useVaultUI();
  const { view, filters, entries } = ui;
  const q = ui.query.trim();
  const folder = folderOf(view);
  const anyFilter = hasAnyFilter(view, filters);
  const folderAllArchived = !!folder && !isArchivedMode(view, filters) && entries.some(e => e.archived && e.folder === folder);

  const [icon, title, message]: [IconName, string, string] =
    q ? ['search', 'No results', `Nothing matches “${q}”. Search looks in names, usernames, cardholder names and notes.`]
      : anyFilter ? ['filter', 'No matches', 'Nothing matches these filters. Try removing one.']
        : view === 'archived' ? ['archive', 'Nothing archived', 'Archive an item to keep it out of your main list without deleting it.']
          : folderAllArchived ? ['archive', 'Everything here is archived', 'Choose Filter, then Archived, to see this folder’s archived items.']
            : !entries.length ? ['key', 'Your vault is empty', 'Add a login, card, bank account or note to get started.']
              : ['archive', 'Everything is archived', 'Open Archived to see your items.'];

  return (
    <div className="empty">
      <span className="empty-i"><Icon name={icon} /></span>
      <h3>{title}</h3>
      <p>{message}</p>
      {anyFilter && <Button variant="ghost" icon="xcircle" onClick={ui.clearFilters}>Clear filters</Button>}
      {!q && view !== 'archived' && !entries.length && <Button icon="plus" onClick={() => ui.openDialog({ kind: 'item' })}>Add item</Button>}
    </div>
  );
}
