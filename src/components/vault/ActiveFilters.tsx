import { activeChecks, FLAGS, folderOf, SORTS, toggled, type FilterState } from '../../lib/filters';
import { TYPES } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';

interface Pill {
  key: string;
  label: string;
  remove: (f: FilterState) => FilterState;
}

/** Removable pills for each active filter, under the page title. */
export function ActiveFilters() {
  const { view, filters, setFilters, clearFilters } = useVaultUI();
  const pills: Pill[] = [];
  filters.types.forEach(t => pills.push({ key: `t:${t}`, label: TYPES[t].plural, remove: f => ({ ...f, types: toggled(f.types, t, false) }) }));
  if (!folderOf(view)) {
    filters.folders.forEach(name => pills.push({
      key: `f:${name}`, label: name ? `Folder: ${name}` : 'No folder', remove: f => ({ ...f, folders: toggled(f.folders, name, false) }),
    }));
  }
  filters.flags.forEach(k => {
    const def = FLAGS.find(x => x.k === k);
    if (def && (!def.folderOnly || folderOf(view))) pills.push({ key: `c:${k}`, label: def.label, remove: f => ({ ...f, flags: toggled(f.flags, k, false) }) });
  });
  if (activeChecks(filters).length > 1 && filters.match === 'any') pills.push({ key: 'match', label: 'Match any', remove: f => ({ ...f, match: 'all' }) });
  if (filters.sort !== 'az') pills.push({ key: 'sort', label: SORTS.find(s => s.k === filters.sort)?.label ?? '', remove: f => ({ ...f, sort: 'az' }) });

  return (
    <div className={pills.length ? 'activef' : 'activef hidden'} id="activeF" aria-label="Active filters">
      {pills.map(p => (
        <button key={p.key} className="af" type="button" aria-label={`Remove filter: ${p.label}`} onClick={() => setFilters(p.remove)}>
          {p.label}<Icon name="close" />
        </button>
      ))}
      {pills.length > 1 && (
        <button className="af-clear" type="button" onClick={clearFilters}>
          <Icon name="xcircle" /><span>Clear all</span>
        </button>
      )}
    </div>
  );
}
