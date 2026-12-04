import { createStore } from './createStore';
import { describe } from './text';

/**
 * Notifications: problems from Firebase, the browser console and icon links, newest first.
 * They live in memory only and clear when the page reloads, so nothing about the vault is written to disk.
 */
export type NoticeLevel = 'error' | 'warning' | 'info';

export interface Notice {
  level: NoticeLevel;
  title: string;
  detail: string;
  at: number;
  count: number;
  read: boolean;
}

const MAX_NOTICES = 100;

export const noticesStore = createStore<Notice[]>([]);

export function notify(level: NoticeLevel, title: string, detail: unknown = ''): void {
  const text = String(detail ?? '').slice(0, 600);
  noticesStore.set(list => {
    const same = list.find(n => n.title === title && n.detail === text);
    const rest = list.filter(n => n !== same);
    const next: Notice = same
      ? { ...same, count: same.count + 1, at: Date.now(), read: false }
      : { level, title, detail: text, at: Date.now(), count: 1, read: false };
    return [next, ...rest].slice(0, MAX_NOTICES);
  });
}

export function markNoticesRead(): void {
  noticesStore.set(list => (list.some(n => !n.read) ? list.map(n => ({ ...n, read: true })) : list));
}

export function clearNotices(): void {
  noticesStore.set([]);
}

let mirrored = false;

/** Copies console warnings/errors, script errors and connection changes into notifications. Call once at startup. */
export function installGlobalReporting(): void {
  if (mirrored) return;
  mirrored = true;
  (['error', 'warn'] as const).forEach(kind => {
    const original = console[kind].bind(console);
    console[kind] = (...args: unknown[]) => {
      original(...args);
      try {
        const text = args.map(describe).join(' ');
        const fromFirebase = /firebase|firestore|auth\//i.test(text);
        const label = kind === 'error' ? 'error' : 'warning';
        // Defer so a console call made while React renders doesn't update state mid-render.
        queueMicrotask(() => notify(kind === 'error' ? 'error' : 'warning', `${fromFirebase ? 'Firebase' : 'Console'} ${label}`, text));
      } catch {
        /* never let reporting break the app */
      }
    };
  });
  window.addEventListener('error', event => {
    if (event.target && event.target !== window) return; // resource errors (icons) are reported where they happen
    const where = event.filename ? `\n${event.filename.split('/').pop()}:${event.lineno}` : '';
    notify('error', 'Script error', (event.message || 'Unknown error') + where);
  });
  window.addEventListener('unhandledrejection', event => notify('error', 'Unhandled error', describe(event.reason)));
  window.addEventListener('offline', () => notify('warning', 'You’re offline', 'Changes can’t be saved until the connection is back.'));
  window.addEventListener('online', () => notify('info', 'Back online', 'Saving works again.'));
}
