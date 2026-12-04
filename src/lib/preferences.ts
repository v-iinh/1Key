import { logActivity } from './activity';
import { createStore } from './createStore';

/**
 * Per-device preferences, kept in localStorage (they're not secret and don't need to sync).
 */
export const AUTO_LOCK_CHOICES = [1, 5, 15, 60] as const;
export type AutoLockMinutes = (typeof AUTO_LOCK_CHOICES)[number];

const AUTO_LOCK_KEY = '1key.autolock';
const DEFAULT_AUTO_LOCK: AutoLockMinutes = 5;

function readAutoLock(): AutoLockMinutes {
  try {
    const stored = Number(localStorage.getItem(AUTO_LOCK_KEY));
    return (AUTO_LOCK_CHOICES as readonly number[]).includes(stored) ? (stored as AutoLockMinutes) : DEFAULT_AUTO_LOCK;
  } catch {
    return DEFAULT_AUTO_LOCK;
  }
}

/** Minutes without a click, key press or touch before the vault locks itself. */
export const autoLockStore = createStore<AutoLockMinutes>(readAutoLock());

export function setAutoLock(minutes: AutoLockMinutes): void {
  if (minutes === autoLockStore.get()) return;
  autoLockStore.set(minutes);
  logActivity(`Set auto-lock to ${autoLockLabel(minutes)}`, 'lock');
  try {
    localStorage.setItem(AUTO_LOCK_KEY, String(minutes));
  } catch {
    /* applies for this session only */
  }
}

export function autoLockLabel(minutes: number): string {
  return minutes === 1 ? '1 minute' : minutes === 60 ? '1 hour' : `${minutes} minutes`;
}
