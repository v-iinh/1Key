import type { IconName } from '../components/common/icons';
import { createStore } from './createStore';
import { auth } from './firebase';
import { decryptWithVaultKey, encryptWithVaultKey, onVaultKeyChange } from './vault/vaultStore';

/**
 * Activity: what happened in the vault on this device (unlocks, password changes, edits, imports…), newest first.
 * Only the last MAX_ACTIVITY entries are kept. They're stored in this browser, encrypted with the vault key, so they
 * can name items without revealing anything to someone who can read the browser's storage.
 */
export const MAX_ACTIVITY = 50;

export interface ActivityEntry {
  at: number;
  text: string;
  icon: IconName;
}

export const activityStore = createStore<ActivityEntry[]>([]);

const storageKey = () => `1key.activity.${auth.currentUser?.uid ?? 'local'}`;
let loaded = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

async function save(): Promise<void> {
  const sealed = await encryptWithVaultKey(activityStore.get());
  if (!sealed) return;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(sealed));
  } catch {
    /* storage full or blocked: the log still works for this session */
  }
}

function saveSoon(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void save(), 300);
}

/** Reads this device's log. Call right after unlocking. */
export async function loadActivity(): Promise<void> {
  try {
    const stored = localStorage.getItem(storageKey());
    const list = stored ? await decryptWithVaultKey<ActivityEntry[]>(JSON.parse(stored)) : [];
    // keep anything logged while the stored log was being read
    activityStore.set(current => [...current, ...list].slice(0, MAX_ACTIVITY));
  } catch {
    // made with an older key (or damaged): start a fresh log rather than fail the unlock
    activityStore.set(current => current.slice(0, MAX_ACTIVITY));
  }
  loaded = true;
  saveSoon();
}

export function logActivity(text: string, icon: IconName = 'check'): void {
  activityStore.set(list => [{ at: Date.now(), text, icon }, ...list].slice(0, MAX_ACTIVITY));
  if (loaded) saveSoon();
}

export function clearActivity(): void {
  activityStore.set([]);
  saveSoon();
}

// After a master password change, re-encrypt the log with the new key.
onVaultKeyChange(() => void save());
