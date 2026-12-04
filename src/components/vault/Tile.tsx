import { useItemLook } from '../../hooks/useItemLook';
import type { ItemGroup } from '../../lib/filters';
import { summary, trashCountdown, trashTimeLeft, TYPES, type VaultItem } from '../../lib/items';
import { paintProps } from '../../lib/look';
import { groupColor, groupIcon } from '../../lib/groupLook';
import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';
import { ItemIcon } from '../common/ItemIcon';

const DESKTOP = '(min-width:861px)';

/** One tile: a name and every item under it. Opens the details sheet, or toggles selection in select mode.
 * On desktop, right-click (or the Menu key) opens a menu of quick actions. */
export function Tile({ group, onMenu }: { group: ItemGroup; onMenu: (at: { x: number; y: number }) => void }) {
  const ui = useVaultUI();
  const look = useItemLook(group.name, groupIcon(ui.all, group.k), groupColor(ui.all, group.k));
  const q = ui.query.trim().toLowerCase();
  const multiple = group.accts.length > 1;
  const isPicked = group.accts.every(a => ui.picked.has(a.id));
  const nameMatches = !q || group.name.toLowerCase().includes(q);
  const inTrash = ui.view === 'trash';
  // the item that leaves the Trash first decides the countdown
  const firstOut = group.accts.reduce((a: VaultItem, b) => ((a.deletedAt ?? 0) <= (b.deletedAt ?? 0) ? a : b));
  const countdown = inTrash ? trashCountdown(firstOut) : null;
  const matchLabel = group.accts.some(a => (a.user ?? '').toLowerCase().includes(q)) ? 'Username match' : 'Details match';

  const onClick = () => {
    if (!ui.selecting) {
      ui.openSheet(group.k);
      return;
    }
    const select = !isPicked;
    ui.setPicked(current => {
      const next = new Set(current);
      group.accts.forEach(a => (select ? next.add(a.id) : next.delete(a.id)));
      return next;
    });
  };

  return (
    <button
      className="tile"
      type="button"
      data-k={group.k}
      aria-label={`${group.name}, ${TYPES[group.type].label}${multiple ? `, ${group.accts.length} items` : ''}`}
      aria-pressed={ui.selecting ? isPicked : undefined}
      onClick={onClick}
      onContextMenu={e => {
        if (!matchMedia(DESKTOP).matches) return; // phones and tablets keep the system's long-press
        e.preventDefault();
        // from the keyboard (Menu key, Shift+F10) there's no pointer position: open beside the tile
        const fromKeyboard = e.clientX === 0 && e.clientY === 0;
        const r = e.currentTarget.getBoundingClientRect();
        onMenu(fromKeyboard ? { x: r.left + 12, y: r.bottom - 12 } : { x: e.clientX, y: e.clientY });
      }}
      aria-haspopup="menu"
      {...paintProps(look.colors)}
    >
      <span className="check" aria-hidden="true"><Icon name="check" w={3} /></span>
      <ItemIcon look={look} />
      <span className="tx">
        <span className="nm">{group.name}</span>
        <span className="sub">
          {ui.view === 'trash'
            ? trashTimeLeft(firstOut)
            : multiple ? `${group.accts.length} ${group.type === 'login' ? 'accounts' : 'items'}` : summary(group.accts[0])}
        </span>
      </span>
      <span className="meta">
        {countdown && (
          <span className={countdown.urgent ? 'chip days urgent' : 'chip days'} title={trashTimeLeft(firstOut)} aria-label={trashTimeLeft(firstOut)}>
            <Icon name="clock" />{countdown.short}
          </span>
        )}
        <span className="chip kind" title={TYPES[group.type].label}><Icon name={TYPES[group.type].icon} /></span>
        {multiple && !inTrash && <span className="chip count"><Icon name="user" />{group.accts.length}</span>}
      </span>
      {!nameMatches && <span className="chip found">{matchLabel}</span>}
      <span className="chev"><Icon name="chev" /></span>
    </button>
  );
}
