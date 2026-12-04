import { TYPE_ORDER, TYPES, type ItemType } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';

/** One-tap type filters (kept for small screens; hidden by the stylesheet on current layouts). */
export function TypeChips() {
  const { filters, setFilters } = useVaultUI();
  const choose = (type: ItemType | null) => setFilters(f => ({ ...f, types: new Set(type ? [type] : []) }));
  return (
    <div className="chips" id="chips" role="group" aria-label="Filter by type">
      <button type="button" aria-pressed={!filters.types.size} onClick={() => choose(null)}>All</button>
      {TYPE_ORDER.map(t => (
        <button key={t} type="button" data-type={t} aria-pressed={filters.types.size === 1 && filters.types.has(t)} onClick={() => choose(t)}>
          {TYPES[t].short ?? TYPES[t].plural}
        </button>
      ))}
    </div>
  );
}
