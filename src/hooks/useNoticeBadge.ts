import { useMemo } from 'react';
import { vaultAlerts, seenAlertsStore } from '../lib/alerts';
import { useStore } from '../lib/createStore';
import { noticesStore } from '../lib/notices';
import { useVaultUI } from '../state/vaultUI';

/**
 * The Console badge: unread errors plus notifications you haven't seen. Red when something needs attention
 * (an error, or an expired item), blue when it's only information.
 */
export function useConsoleBadge() {
  const { entries, trash } = useVaultUI();
  const notices = useStore(noticesStore);
  const seen = useStore(seenAlertsStore);
  const alerts = useMemo(() => vaultAlerts(entries, trash), [entries, trash]);
  const unreadErrors = notices.filter(n => !n.read);
  const unseenAlerts = alerts.filter(a => !seen.has(a.id));
  return {
    alerts,
    unseenAlerts: unseenAlerts.length,
    unreadErrors: unreadErrors.length,
    count: unreadErrors.length + unseenAlerts.length,
    urgent: unreadErrors.some(n => n.level !== 'info') || unseenAlerts.some(a => a.level === 'error'),
  };
}
