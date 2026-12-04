import { notify } from './notices';

/**
 * Icon images, checked once per session and kept in memory only (nothing about your accounts is written to disk).
 * Later renders reuse the result, so tiles don't flicker or refetch while you search or edit.
 * A URL that fails is remembered and shows initials until the page reloads.
 */
type IconState = boolean | Promise<boolean>;

const states = new Map<string, IconState>();

/** true = loaded, false = broken, undefined = not checked yet. */
export function iconStatus(url: string): boolean | undefined {
  const state = states.get(url);
  return typeof state === 'boolean' ? state : undefined;
}

/**
 * Checks that an icon URL loads. `namesUsing` lists the items that use it, for the notification if it fails.
 */
export function loadIcon(url: string, namesUsing: () => string[] = () => []): Promise<boolean> {
  const state = states.get(url);
  if (state !== undefined) return Promise.resolve(state);
  const promise = new Promise<boolean>(resolve => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.onload = () => {
      states.set(url, true);
      resolve(true);
    };
    img.onerror = () => {
      states.set(url, false);
      resolve(false);
      const names = namesUsing();
      const who = names.length ? ` for ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}` : '';
      notify('warning', `Icon didn’t load${who}`, url.startsWith('data:') ? 'Embedded data:image link' : url);
    };
    img.src = url;
  });
  states.set(url, promise);
  return promise;
}
