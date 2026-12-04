import { getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { KEY_ITERATIONS } from '../../config';
import { createStore } from '../createStore';
import { decryptJson, deriveKey, encryptJson, fromBase64, randomBytes, toBase64 } from '../crypto';
import { auth, db, vaultRef } from '../firebase';
import type { VaultItem } from '../items';
import { notify } from '../notices';
import { describe, errorCode } from '../text';
import { toast } from '../toast';
import { migrateItems } from './migrate';
import { cacheVault } from './sessionCache';
import { toVaultDoc, type VaultDoc } from './types';

/**
 * The unlocked vault: decrypted items in memory plus the key that encrypts them.
 * Components read `entries` through `vaultStore`; everything that changes items goes through `saveEntries`.
 */
interface Session {
  key: CryptoKey;
  salt: Uint8Array<ArrayBuffer>;
  iterations: number;
  /** the Firestore version this device last saw; a save must be exactly one more */
  version: number;
}

export const vaultStore = createStore<VaultItem[]>([]);

let session: Session | null = null;
/** The latest encrypted vault known to this tab (from Firestore or the session cache), or null for a new user. */
let remote: VaultDoc | null = null;

export const getRemote = () => remote;
export const isUnlocked = () => session !== null;

function rememberRemote(doc: VaultDoc | null): void {
  remote = doc;
  const uid = auth.currentUser?.uid;
  if (doc && uid) cacheVault(uid, doc);
}

export function setRemote(doc: VaultDoc | null): void {
  rememberRemote(doc);
}

async function decryptVault(key: CryptoKey, doc: VaultDoc): Promise<VaultItem[]> {
  return migrateItems(await decryptJson<VaultItem[]>(key, doc.iv, doc.data));
}

/** Decrypts the known vault with a master password. Throws if the password is wrong. */
export async function unlockVault(password: string): Promise<void> {
  if (!remote) throw new Error('No vault to unlock');
  const salt = fromBase64(remote.salt);
  const iterations = remote.iter || KEY_ITERATIONS;
  const key = await deriveKey(password, salt, iterations);
  const entries = await decryptVault(key, remote);
  session = { key, salt, iterations, version: remote.version };
  vaultStore.set(entries);
}

/** Creates an empty vault protected by a new master password. Returns false if it couldn't be saved. */
export async function createVault(password: string): Promise<boolean> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, KEY_ITERATIONS);
  session = { key, salt, iterations: KEY_ITERATIONS, version: 0 };
  vaultStore.set([]);
  const saved = await saveEntries([]);
  if (!saved) session = null;
  return saved;
}

export type ChangePasswordResult = 'changed' | 'wrong' | 'failed';

/**
 * Re-encrypts the vault with a new master password: a new salt and key, current iteration count, one save.
 * The current password is checked against the stored vault first. If the save fails, nothing changes.
 */
export async function changeMasterPassword(currentPassword: string, newPassword: string): Promise<ChangePasswordResult> {
  if (!session || !remote) return 'failed';
  try {
    const check = await deriveKey(currentPassword, fromBase64(remote.salt), remote.iter || KEY_ITERATIONS);
    await decryptJson(check, remote.iv, remote.data);
  } catch {
    return 'wrong';
  }
  const previous = session;
  const salt = randomBytes(16);
  const key = await deriveKey(newPassword, salt, KEY_ITERATIONS);
  session = { key, salt, iterations: KEY_ITERATIONS, version: previous.version };
  const saved = await saveEntries(vaultStore.get());
  if (!saved) {
    // Back to the old key. If another device saved first, load its vault (it's still under the old password).
    session = previous;
    await reloadAfterConflict();
    return 'failed';
  }
  keyChangeListeners.forEach(listener => listener());
  return 'changed';
}

/**
 * The current items, encrypted with the current master password's key, for an encrypted backup file.
 * Decrypting it needs the same master password; the salt and iteration count travel with it.
 */
export async function encryptCurrentItems(): Promise<VaultDoc | null> {
  if (!session) return null;
  // the Trash isn't backed up: deleted items stay deleted
  const { iv, data } = await encryptJson(session.key, vaultStore.get().filter(e => !e.deletedAt));
  return { salt: toBase64(session.salt), iv: toBase64(iv), data: toBase64(data), iter: session.iterations, version: session.version };
}

/** Decrypts items from an encrypted backup with the password it was made with. Throws if the password is wrong. */
export async function decryptBackupItems(doc: Pick<VaultDoc, 'salt' | 'iv' | 'data' | 'iter'>, password: string): Promise<VaultItem[]> {
  const key = await deriveKey(password, fromBase64(doc.salt), doc.iter || KEY_ITERATIONS);
  return decryptVault(key, { ...doc, version: 0 });
}

/** Encrypts any value with the unlocked vault's key (for data kept on this device, like the activity log). */
export async function encryptWithVaultKey(value: unknown): Promise<{ iv: string; data: string } | null> {
  if (!session) return null;
  const { iv, data } = await encryptJson(session.key, value);
  return { iv: toBase64(iv), data: toBase64(data) };
}

/** The reverse of encryptWithVaultKey. Throws if it was encrypted with another key. */
export async function decryptWithVaultKey<T>(sealed: { iv: string; data: string }): Promise<T> {
  if (!session) throw new Error('The vault is locked');
  return decryptJson<T>(session.key, sealed.iv, sealed.data);
}

/** Called after the key changes (master password change), so data sealed with the old key can be re-sealed. */
const keyChangeListeners = new Set<() => void>();
export function onVaultKeyChange(listener: () => void): () => void {
  keyChangeListeners.add(listener);
  return () => keyChangeListeners.delete(listener);
}

/** Forgets the key and the decrypted items. */
export function forgetVault(): void {
  session = null;
  vaultStore.set([]);
}

/**
 * Encrypts and saves the items. Only ciphertext is sent. A version check (in a transaction, and in the Firestore
 * rules) stops an out-of-date device from overwriting newer data; on a conflict the latest vault is loaded instead.
 */
export async function saveEntries(next: VaultItem[]): Promise<boolean> {
  if (!session) return false;
  const current = session;
  vaultStore.set(next);
  const { iv, data } = await encryptJson(current.key, next);
  const doc: VaultDoc = { salt: toBase64(current.salt), iv: toBase64(iv), data: toBase64(data), iter: current.iterations, version: current.version + 1 };
  const ref = vaultRef();
  try {
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const stored = snap.exists() ? Number(snap.data()?.version ?? 0) : 0;
      if (stored !== current.version) throw new Error('conflict');
      tx.set(ref, { ...doc, updatedAt: serverTimestamp() });
    });
    current.version = doc.version;
    rememberRemote(doc);
    return true;
  } catch (error) {
    if ((error as Error).message === 'conflict' || errorCode(error) === 'permission-denied') {
      await reloadAfterConflict();
      toast('Another device saved changes first. Latest version loaded. Repeat your edit.');
      const code = errorCode(error);
      notify('warning', 'Save conflict', `Another device saved first, so the latest vault was loaded. Repeat your last change.${code ? `\n${code}` : ''}`);
    } else {
      toast('Not saved. Check your connection and try again.');
      notify('error', 'Couldn’t save to Firebase', describe(error));
    }
    return false;
  }
}

async function reloadAfterConflict(): Promise<void> {
  if (!session) return;
  try {
    const snap = await getDoc(vaultRef());
    const doc = toVaultDoc(snap.data(), KEY_ITERATIONS);
    if (!doc) return;
    rememberRemote(doc);
    vaultStore.set(await decryptVault(session.key, doc));
    session.version = doc.version;
  } catch {
    /* keep what we have; the next save will try again */
  }
}

export type RemoteUpdate = 'none' | 'updated' | 'lock';

/**
 * Newer data from Firestore arrived after the cached copy was used. While unlocked, the newer items replace the
 * current ones; if the vault was recreated or removed elsewhere, the caller should lock.
 */
export async function applyRemoteUpdate(next: VaultDoc | null): Promise<RemoteUpdate> {
  const before = remote;
  rememberRemote(next);
  if (!session) return 'none';
  if (!next || next.salt !== before?.salt) {
    notify('warning', 'Vault changed on another device', 'Its master password was changed, or it was recreated or removed, so this device locked.');
    return 'lock';
  }
  try {
    vaultStore.set(await decryptVault(session.key, next));
    session.version = next.version;
    toast('Updated with changes from another device');
    return 'updated';
  } catch (error) {
    notify('error', 'Couldn’t read the newer vault', describe(error));
    return 'lock';
  }
}
