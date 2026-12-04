import { useItemLook } from '../../hooks/useItemLook';
import type { ItemGroup } from '../../lib/filters';
import { summary, trashTimeLeft, TYPES } from '../../lib/items';
import { paintProps } from '../../lib/look';
import { groupColor, groupIcon } from '../../lib/groupLook';
import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';
import { ItemIcon } from '../common/ItemIcon';

/** One tile: a name and every item under it. Opens the details sheet, or toggles selection in select mode. */
export function Tile({ group }: { group: ItemGroup }) {
  const ui = useVaultUI();
  const look = useItemLook(group.name, groupIcon(ui.all, group.k), groupColor(ui.all, group.k));
  const q = ui.query.trim().toLowerCase();
  const multiple = group.accts.length > 1;
  const isPicked = group.accts.every(a => ui.picked.has(a.id));
  const nameMatches = !q || group.name.toLowerCase().includes(q);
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
      {...paintProps(look.colors)}
    >
      <span className="check" aria-hidden="true"><Icon name="check" w={3} /></span>
      <ItemIcon look={look} />
      <span className="tx">
        <span className="nm">{group.name}</span>
        <span className="sub">
          {ui.view === 'trash'
            ? trashTimeLeft(group.accts.reduce((a, b) => ((a.deletedAt ?? 0) < (b.deletedAt ?? 0) ? a : b)))
            : multiple ? `${group.accts.length} ${group.type === 'login' ? 'accounts' : 'items'}` : summary(group.accts[0])}
        </span>
      </span>
      <span className="meta">
        <span className="chip kind" title={TYPES[group.type].label}><Icon name={TYPES[group.type].icon} /></span>
        {multiple && <span className="chip count"><Icon name="user" />{group.accts.length}</span>}
      </span>
      {!nameMatches && <span className="chip found">{matchLabel}</span>}
      <span className="chev"><Icon name="chev" /></span>
    </button>
  );
}
