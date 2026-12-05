import { createStore } from './createStore';
import { CODES_LOW, expiryStatus, isPhrase, itemExpiry, purgeTime, recoveryCodeCounts, renewsSoon, TYPES, typeOf, type VaultItem } from './items';
import { plural } from './text';

/**
 * Notifications about the vault itself, worked out from your items each time (nothing extra is stored about
 * them): what has expired, what expires soon, and Trash items that are about to be removed.
 */
export interface VaultAlert {
  /** stable id, so the badge only counts alerts you haven't seen */
  id: string;
  level: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  /** the item it's about, when there is one (opens its details) */
  item?: VaultItem;
  /** where that item lives */
  view?: 'all' | 'archived' | 'trash';
}

const DAY = 864e5;
const monthYear = (d: Date) => d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

export function vaultAlerts(entries: VaultItem[], trash: VaultItem[], now = Date.now()): VaultAlert[] {
  const alerts: VaultAlert[] = [];
  const live = entries.filter(e => !e.archived);
  for (const item of live) {
    const status = expiryStatus(item, now);
    const end = itemExpiry(item);
    if (!status || !end) continue;
    const name = `“${item.subject.trim()}”`;
    const label = TYPES[typeOf(item)].label;
    if (status === 'expired') {
      alerts.push({ id: `${item.id}:expired:${end.getTime()}`, level: 'error', title: `${name} has expired`, detail: `${label}, expired at the end of ${monthYear(end)}.`, item: item, view: 'all' });
    } else {
      const days = Math.max(1, Math.ceil((end.getTime() - now) / DAY));
      alerts.push({ id: `${item.id}:soon:${end.getTime()}`, level: 'warning', title: `${name} expires in ${plural(days, 'day', 'days')}`, detail: `${label}, valid until the end of ${monthYear(end)}.`, item: item, view: 'all' });
    }
  }
  // most urgent first: expired, then soonest
  alerts.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1) || (itemExpiry(a.item!)!.getTime() - itemExpiry(b.item!)!.getTime()));

  for (const item of live) {
    const name = `“${item.subject.trim()}”`;
    // renewals coming up
    const renewal = renewsSoon(item, now);
    if (renewal) {
      const days = Math.max(0, Math.ceil((renewal.date.getTime() - now) / DAY));
      const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
      const on = renewal.date.toLocaleDateString(undefined, { dateStyle: 'long' });
      alerts.push({
        id: `${item.id}:renews:${renewal.field.id}:${renewal.date.getTime()}`, level: 'info',
        title: `${name} renews ${when}`, detail: `${renewal.field.label || 'Renews'}: ${on}${renewal.field.repeat ? ` (repeats ${renewal.field.repeat})` : ''}.`,
        item, view: 'all',
      });
    }
    // recovery codes running out
    if (typeOf(item) === 'codes' && !isPhrase(item)) {
      const { total, left } = recoveryCodeCounts(item);
      if (total && left <= CODES_LOW) {
        alerts.push({
          id: `${item.id}:codes:${left}`, level: left ? 'warning' : 'error',
          title: left ? `${name} has ${plural(left, 'recovery code', 'recovery codes')} left` : `${name} has no recovery codes left`,
          detail: 'Make new ones in the account’s security settings, then paste them in here.', item, view: 'all',
        });
      }
    }
  }
  const leavingSoon = trash.filter(e => purgeTime(e) - now < DAY);
  if (leavingSoon.length) {
    const first = Math.min(...leavingSoon.map(purgeTime));
    alerts.push({
      id: `trash:${first}:${leavingSoon.length}`, level: 'info',
      title: `${plural(leavingSoon.length, 'item', 'items')} in the Trash ${leavingSoon.length === 1 ? 'is' : 'are'} deleted for good within a day`,
      detail: 'Restore anything you still need from the Trash.', view: 'trash',
    });
  }
  return alerts;
}

/* ---------- which alerts you've seen (ids only; kept on this device) ---------- */

const SEEN_KEY = '1key.seenAlerts';
function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export const seenAlertsStore = createStore<ReadonlySet<string>>(readSeen());

/** Marks these alerts seen, and forgets ids that no longer exist. */
export function markAlertsSeen(alerts: VaultAlert[]): void {
  const ids = new Set(alerts.map(a => a.id));
  seenAlertsStore.set(ids);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...ids]));
  } catch {
    /* seen state lasts for this session */
  }
}
