import { groupKey, type VaultItem } from './items';

/** The icon shared by every item with this type + name (the first one set wins). */
export function groupIcon(entries: VaultItem[], key: string): string {
  return entries.find(e => groupKey(e) === key && e.icon)?.icon ?? '';
}

/** The background color shared by every item with this type + name. */
export function groupColor(entries: VaultItem[], key: string): string {
  return entries.find(e => groupKey(e) === key && e.color)?.color ?? '';
}
