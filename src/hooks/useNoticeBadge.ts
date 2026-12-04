import { useStore } from '../lib/createStore';
import { noticesStore } from '../lib/notices';

/** Unread notifications, and whether any of them is a problem (red) rather than just information (blue). */
export function useNoticeBadge() {
  const notices = useStore(noticesStore);
  const unread = notices.filter(n => !n.read);
  return { unread: unread.length, hasProblems: unread.some(n => n.level !== 'info') };
}
