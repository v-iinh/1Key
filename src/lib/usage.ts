import { TYPE_ORDER, typeOf, type CustomField, type ItemType, type VaultItem } from './items';

/**
 * Orders things by how often they're used, most used first. Ties keep the original order, so a new vault looks
 * the same as before.
 */
export function byUse<T>(list: readonly T[], uses: (item: T) => number): T[] {
  return list.map((item, i) => ({ item, i, n: uses(item) })).sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.item);
}

/** Item types, by how many items of each type the vault holds. */
export function typesByUse(entries: VaultItem[]): ItemType[] {
  const counts = new Map<ItemType, number>();
  for (const e of entries) counts.set(typeOf(e), (counts.get(typeOf(e)) ?? 0) + 1);
  return byUse(TYPE_ORDER, t => counts.get(t) ?? 0);
}

/** How many custom fields of each kind the vault holds, by option key ("text", "hidden", "pin"…). */
export function fieldKindCounts(entries: VaultItem[], keyOf: (f: CustomField) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of entries) for (const f of e.custom ?? []) counts.set(keyOf(f), (counts.get(keyOf(f)) ?? 0) + 1);
  return counts;
}

/* ---------- filter options: how often you turn each one on (counts only, on this device) ---------- */

const FILTER_USE_KEY = '1key.filterUse';

export function filterUse(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FILTER_USE_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/** Count one use of a filter option ("type:card", "flag:expired", "folder:Work"…). */
export function recordFilterUse(key: string): void {
  const counts = filterUse();
  counts[key] = (counts[key] ?? 0) + 1;
  try {
    localStorage.setItem(FILTER_USE_KEY, JSON.stringify(counts));
  } catch {
    /* ordering just won't adapt */
  }
}
