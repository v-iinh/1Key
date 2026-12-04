import { useCallback, useState } from 'react';
import type { ItemGroup } from '../../lib/filters';
import { useVaultUI } from '../../state/vaultUI';
import { EmptyState } from './EmptyState';
import { ItemContextMenu, type MenuPosition } from './ItemContextMenu';
import { Tile } from './Tile';

/** The tiles for the current page, as a grid or a list. */
export function ItemGrid() {
  const { groups, layout, selecting } = useVaultUI();
  const [menu, setMenu] = useState<{ group: ItemGroup; at: MenuPosition } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const className = ['grid', layout === 'list' && 'list', selecting && 'selecting'].filter(Boolean).join(' ');
  // the menu follows the tile if the vault changes underneath it, and closes if the tile is gone
  const menuGroup = menu && groups.find(g => g.k === menu.group.k);
  return (
    <div className={className} id="grid">
      {groups.length
        ? groups.map(g => <Tile key={g.k} group={g} onMenu={at => setMenu({ group: g, at })} />)
        : <EmptyState />}
      {menu && menuGroup && <ItemContextMenu group={menuGroup} at={menu.at} onClose={closeMenu} />}
    </div>
  );
}
