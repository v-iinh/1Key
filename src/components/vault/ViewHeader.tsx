import { useConfirmTap } from '../../hooks/useConfirmTap';
import { useVaultActions } from '../../hooks/useVaultActions';
import { filterCount, folderOf, inCurrentView, isArchivedMode, isNarrowing } from '../../lib/filters';
import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';
import { FilterPanel } from '../filters/FilterPanel';
import { LayoutToggle } from './LayoutToggle';

/** "x items", "3 of 21 items", "1 archived item". */
function useCountLabel(): string {
  const { groups, context, view, filters } = useVaultUI();
  const shown = groups.reduce((n, g) => n + g.accts.length, 0);
  const archivedFolder = !!folderOf(view) && isArchivedMode(view, filters);
  const noun = (n: number) => (archivedFolder ? (n === 1 ? ' archived item' : ' archived items') : n === 1 ? ' item' : ' items');
  if (!isNarrowing(view, filters)) return shown + noun(shown);
  const total = context.entries.filter(e => inCurrentView(e, view, filters)).length;
  return `${shown} of ${total}${archivedFolder ? ' archived items' : ' items'}`;
}

/** The page title, its count and the page's tools (folder settings, filter, select, layout). */
export function ViewHeader() {
  const ui = useVaultUI();
  const folder = folderOf(ui.view);
  const title = ui.view === 'archived' ? 'Archived' : ui.view === 'trash' ? 'Trash' : folder ?? 'All items';
  const actions = useVaultActions();
  const emptying = useConfirmTap();
  const count = useCountLabel();
  const activeFilters = filterCount(ui.view, ui.filters);

  return (
    <div className="head">
      <div className="crumb"><h2 id="viewTitle">{title}</h2><span id="count">{count}</span></div>
      <div className="head-acts">
        <button className={folder ? 'btn ghost sm' : 'btn ghost sm hidden'} type="button" id="folderSettings" aria-label="Folder settings" onClick={() => ui.openDialog({ kind: 'folderSettings' })}>
          <Icon name="gear" /><span>Settings</span>
        </button>
        {ui.view === 'trash' && ui.trash.length > 0 && (
          <button className={emptying.armed ? 'btn danger sm sure' : 'btn ghost danger-ghost sm'} type="button" id="emptyTrash"
            aria-label={emptying.armed ? 'Tap again to empty the Trash' : 'Empty Trash'}
            onClick={() => emptying.confirm(actions.emptyTrash)}>
            <Icon name="trash" /><span>{emptying.armed ? 'Empty Trash?' : 'Empty'}</span>
          </button>
        )}
        <button
          className="btn ghost sm"
          type="button"
          id="filterBtn"
          aria-expanded={ui.filterOpen}
          aria-controls="filterPop"
          aria-label={activeFilters ? `Filter, ${activeFilters} active` : 'Filter'}
          onClick={() => ui.setFilterOpen(!ui.filterOpen)}
        >
          <Icon name="filter" w={2} join={false} /><span>Filter</span>
          <span className={activeFilters ? 'fcount' : 'fcount hidden'} id="filterCount">{activeFilters}</span>
        </button>
        <FilterPanel />
        <button
          className="btn ghost sm"
          type="button"
          id="selectBtn"
          aria-pressed={ui.selecting}
          aria-label={ui.selecting ? 'Cancel selecting' : 'Select'}
          onClick={() => ui.setSelecting(!ui.selecting)}
        >
          {ui.selecting ? <Icon name="close" /> : <Icon name="selectCircle" w={2} />}
          <span>{ui.selecting ? 'Cancel' : 'Select'}</span>
        </button>
        <LayoutToggle />
      </div>
    </div>
  );
}
