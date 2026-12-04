import { notify } from './notices';
import { describe } from './text';
import { toast } from './toast';

/** Copied secrets are wiped from the clipboard after this long. */
export const CLIPBOARD_CLEAR_SECONDS = 60;

let clearTimer: ReturnType<typeof setTimeout> | undefined;
let secretPending = false;

/**
 * Empties the clipboard. Browsers only allow this while the page has focus, so if it's in the background the
 * wipe waits until you come back. (Reading the clipboard first would need a permission prompt, so it isn't checked.)
 */
async function wipe(): Promise<void> {
  try {
    await navigator.clipboard.writeText('');
    secretPending = false;
  } catch {
    window.addEventListener('focus', () => void wipe(), { once: true });
  }
}

/** Wipes a copied secret right away (used when the vault locks). */
export async function clearClipboardNow(): Promise<void> {
  clearTimeout(clearTimer);
  if (secretPending) await wipe();
}

/**
 * Copies a value and says so. Secrets (passwords, codes, hidden fields) are wiped from the clipboard after
 * CLIPBOARD_CLEAR_SECONDS; copying another secret restarts the countdown.
 */
export async function copyToClipboard(label: string, value: string, { secret = false } = {}): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
  } catch (error) {
    toast('Copy is blocked. Use Show instead.');
    notify('warning', 'Clipboard blocked', describe(error));
    return;
  }
  if (!secret) {
    toast(`${label} copied`);
    return;
  }
  secretPending = true;
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => void wipe(), CLIPBOARD_CLEAR_SECONDS * 1000);
  toast(`${label} copied. Clears in ${CLIPBOARD_CLEAR_SECONDS} seconds`);
}
