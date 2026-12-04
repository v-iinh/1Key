import type { IconName } from '../components/common/icons';
import { fieldValue, groupKey, searchText, summary, typeOf, type ItemType, type VaultItem } from './items';
import { isWeakPassword } from './password';
import { byName } from './text';

/* ---------- pages ---------- */

/** The page being shown: everything, the archive, or one folder. */
export type View = 'all' | 'archived' | `folder:${string}`;

export function folderOf(view: View): string | null {
  return view.startsWith('folder:') ? view.slice(7) : null;
}

/** Folders are names stored on items; a folder exists while something is in it. */
export function folderNames(entries: VaultItem[]): string[] {
  return [...new Set(entries.map(e => e.folder).filter((f): f is string => !!f))].sort(byName);
}

export function folderStats(entries: VaultItem[], folder: string) {
  const active = entries.filter(e => e.folder === folder && !e.archived);
  const archived = entries.filter(e => e.folder === folder && e.archived);
  return { active, archived, all: active.concat(archived) };
}

/* ---------- filter state ---------- */

export type FlagKey =
  | 'archived' | 'reused' | 'weak' | 'nopass' | 'expired' | 'expiring' | 'nouser' | 'notes' | 'noicon' | 'multi';
export type SortKey = 'az' | 'za' | 'most';
export type MatchMode = 'all' | 'any';

export interface FilterState {
  types: ReadonlySet<ItemType>;
  /** '' means "No folder" */
  folders: ReadonlySet<string>;
  flags: ReadonlySet<FlagKey>;
  sort: SortKey;
  match: MatchMode;
}

export const EMPTY_FILTERS: FilterState = { types: new Set(), folders: new Set(), flags: new Set(), sort: 'az', match: 'all' };

/** Returns a copy of `set` with `value` added or removed. */
export function toggled<T>(set: ReadonlySet<T>, value: T, on = !set.has(value)): Set<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

export interface FlagDef {
  k: FlagKey;
  group: 'Status' | 'Security' | 'Details';
  label: string;
  hint?: string;
  /** only shown on a folder's page */
  folderOnly?: boolean;
}

export const FLAGS: FlagDef[] = [
  { k: 'archived', group: 'Status', label: 'Archived', hint: 'Archived items in this folder', folderOnly: true },
  { k: 'reused', group: 'Security', label: 'Reused password', hint: 'Same password as another login' },
  { k: 'weak', group: 'Security', label: 'Weak password', hint: 'Short, or uses few kinds of characters' },
  { k: 'nopass', group: 'Security', label: 'No password' },
  { k: 'expired', group: 'Security', label: 'Card expired' },
  { k: 'expiring', group: 'Security', label: 'Card expiring soon', hint: 'Within the next 90 days' },
  { k: 'nouser', group: 'Details', label: 'No username' },
  { k: 'notes', group: 'Details', label: 'Has notes' },
  { k: 'noicon', group: 'Details', label: 'No icon' },
  { k: 'multi', group: 'Details', label: 'Several under one name', hint: 'Names with more than one item' },
];

export const SORTS: { k: SortKey; label: string; icon: IconName }[] = [
  { k: 'az', label: 'Name A–Z', icon: 'sortAsc' },
  { k: 'za', label: 'Name Z–A', icon: 'sortDesc' },
  { k: 'most', label: 'Most items', icon: 'stack' },
];

const DAY = 864e5;

function cardExpiry(item: VaultItem): Date | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(fieldValue(item, 'exp'));
  return m ? new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59) : null;
}

/** The "show only" tests. Some compare items with each other, so they're built for the whole vault. */
export function buildFlagTests(entries: VaultItem[]): Record<FlagKey, (item: VaultItem) => boolean> {
  const passwordUses = new Map<string, number>();
  const groupSizes = new Map<string, number>();
  const groupsWithIcon = new Set<string>();
  for (const e of entries) {
    if (typeOf(e) === 'login' && e.pass) passwordUses.set(e.pass, (passwordUses.get(e.pass) ?? 0) + 1);
    const sizeKey = `${groupKey(e)}|${e.archived ? 1 : 0}`;
    groupSizes.set(sizeKey, (groupSizes.get(sizeKey) ?? 0) + 1);
    if (e.icon) groupsWithIcon.add(groupKey(e));
  }
  const isLogin = (e: VaultItem) => typeOf(e) === 'login';
  return {
    archived: e => !!e.archived,
    reused: e => isLogin(e) && !!e.pass && (passwordUses.get(e.pass) ?? 0) > 1,
    weak: e => isLogin(e) && !!e.pass && isWeakPassword(e.pass),
    nopass: e => isLogin(e) && !e.pass,
    expired: e => {
      const end = typeOf(e) === 'card' ? cardExpiry(e) : null;
      return !!end && end.getTime() < Date.now();
    },
    expiring: e => {
      const end = typeOf(e) === 'card' ? cardExpiry(e) : null;
      return !!end && end.getTime() >= Date.now() && end.getTime() - Date.now() < 90 * DAY;
    },
    nouser: e => isLogin(e) && !e.user,
    notes: e => !!(e.notes ?? '').trim(),
    noicon: e => !groupsWithIcon.has(groupKey(e)),
    multi: e => (groupSizes.get(`${groupKey(e)}|${e.archived ? 1 : 0}`) ?? 0) > 1,
  };
}

/* ---------- what a page shows ---------- */

/** Everything a page needs to decide which items it shows. */
export interface ViewContext {
  entries: VaultItem[];
  view: View;
  filters: FilterState;
  query: string;
  tests: Record<FlagKey, (item: VaultItem) => boolean>;
}

/** The "show only" checks, without the folder page's Archived switch. */
export function activeChecks(filters: FilterState): FlagKey[] {
  return [...filters.flags].filter(k => k !== 'archived');
}

/** Archived items show on the Archived page, or in a folder when Filter > Archived is on. A page never mixes the two. */
export function isArchivedMode(view: View, filters: FilterState): boolean {
  return view === 'archived' || (!!folderOf(view) && filters.flags.has('archived'));
}

export function inCurrentView(item: VaultItem, view: View, filters: FilterState): boolean {
  const folder = folderOf(view);
  const archivedMode = isArchivedMode(view, filters);
  return (archivedMode ? !!item.archived : !item.archived) && (!folder || item.folder === folder);
}

/** Filters that change the "x of y items" count (the folder's Archived switch doesn't). */
export function isNarrowing(view: View, filters: FilterState): boolean {
  return filters.types.size > 0 || (!folderOf(view) && filters.folders.size > 0) || activeChecks(filters).length > 0;
}

export function hasAnyFilter(view: View, filters: FilterState): boolean {
  return isNarrowing(view, filters) || (!!folderOf(view) && filters.flags.has('archived'));
}

/** The number on the Filter button. */
export function filterCount(view: View, filters: FilterState): number {
  return filters.types.size + (folderOf(view) ? 0 : filters.folders.size) + filters.flags.size + (filters.sort !== 'az' ? 1 : 0);
}

type FilterSection = 'types' | 'folders' | 'flags';

/** Whether an item passes the filters. `skip` leaves one section out (used for the counts beside its options). */
export function passesFilters(item: VaultItem, ctx: ViewContext, skip?: FilterSection): boolean {
  const { filters, view, tests } = ctx;
  if (skip !== 'types' && filters.types.size && !filters.types.has(typeOf(item))) return false;
  if (skip !== 'folders' && !folderOf(view) && filters.folders.size && !filters.folders.has(item.folder ?? '')) return false;
  if (skip !== 'flags') {
    const checks = activeChecks(filters);
    if (checks.length) {
      const hit = (k: FlagKey) => tests[k](item);
      if (filters.match === 'any' ? !checks.some(hit) : !checks.every(hit)) return false;
    }
  }
  return true;
}

/** One tile: every item sharing a type and name. */
export interface ItemGroup {
  k: string;
  archived: boolean;
  accts: VaultItem[];
  name: string;
  type: ItemType;
}

export function sortGroups(groups: ItemGroup[], sort: SortKey): ItemGroup[] {
  return groups.sort((a, b) =>
    sort === 'za' ? byName(b.name, a.name)
      : sort === 'most' ? (b.accts.length - a.accts.length) || byName(a.name, b.name)
        : byName(a.name, b.name));
}

/** The tiles a page shows, sorted. Within a tile, the primary item comes first. */
export function visibleGroups(ctx: ViewContext): ItemGroup[] {
  const q = ctx.query.trim().toLowerCase();
  const hits = ctx.entries.filter(e =>
    inCurrentView(e, ctx.view, ctx.filters) && passesFilters(e, ctx) && (!q || searchText(e).includes(q)));
  const byKey = new Map<string, VaultItem[]>();
  for (const e of hits) {
    const k = groupKey(e);
    byKey.set(k, [...(byKey.get(k) ?? []), e]);
  }
  const groups = [...byKey.entries()].map(([k, accts]) => ({
    k,
    archived: accts.every(a => a.archived),
    accts: accts.sort((a, b) => Number(!!b.primary) - Number(!!a.primary) || byName(summary(a), summary(b))),
    name: accts[0].subject.trim(),
    type: typeOf(accts[0]),
  }));
  return sortGroups(groups, ctx.filters.sort);
}

/** How many tiles (distinct type + name) a list of items makes. */
export function groupKeyCount(items: VaultItem[]): number {
  return new Set(items.map(groupKey)).size;
}

/** Tiles an option would leave on its own (the option's own section is ignored, the others still apply). */
export function tilesFor(ctx: ViewContext, skip: FilterSection, test: (item: VaultItem) => boolean): number {
  return new Set(ctx.entries.filter(e => inCurrentView(e, ctx.view, ctx.filters) && passesFilters(e, ctx, skip) && test(e)).map(groupKey)).size;
}
