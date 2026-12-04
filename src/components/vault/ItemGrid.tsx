import { useVaultUI } from '../../state/vaultUI';
import { EmptyState } from './EmptyState';
import { Tile } from './Tile';

/** The tiles for the current page, as a grid or a list. */
export function ItemGrid() {
  const { groups, layout, selecting } = useVaultUI();
  const className = ['grid', layout === 'list' && 'list', selecting && 'selecting'].filter(Boolean).join(' ');
  return (
    <div className={className} id="grid">
      {groups.length ? groups.map(g => <Tile key={g.k} group={g} />) : <EmptyState />}
    </div>
  );
}
