import type { VaultDoc } from './types';

/**
 * The encrypted vault (exactly what Firestore stores) is kept in sessionStorage for this tab, so locking and
 * unlocking again, or reloading, shows the unlock screen straight away instead of waiting on Firestore.
 * Only ciphertext is cached: never the master password, the key or decrypted items. The cache ends when the tab
 * closes and is wiped on sign-out. Firestore is still checked in the background, and newer data replaces the copy.
 */
const PREFIX = '1key.vault.';

export function cacheVault(uid: string, vault: VaultDoc): void {
  try {
    sessionStorage.setItem(PREFIX + uid, JSON.stringify(vault));
  } catch {
    /* storage full or blocked: the app works without the cache */
  }
}

export function readCachedVault(uid: string): VaultDoc | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(PREFIX + uid) ?? 'null') as VaultDoc | null;
    return v && v.salt && v.iv && v.data && Number.isInteger(v.version) ? v : null;
  } catch {
    return null;
  }
}

export function clearVaultCache(): void {
  try {
    Object.keys(sessionStorage).filter(k => k.startsWith(PREFIX)).forEach(k => sessionStorage.removeItem(k));
  } catch {
    /* nothing to clear */
  }
}
