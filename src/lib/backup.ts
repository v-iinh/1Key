import { itemIdentity, type VaultItem } from './items';
import { decryptBackupItems, encryptCurrentItems } from './vault/vaultStore';

/**
 * Encrypted backups: a file holding the vault encrypted exactly like Firestore stores it, readable only with the
 * master password it was made with. Safe to keep anywhere (a USB stick, another cloud), unlike a CSV export.
 */
const FORMAT = '1key-backup';
const FORMAT_VERSION = 1;

export interface BackupFile {
  format: typeof FORMAT;
  version: number;
  created: string;
  salt: string;
  iv: string;
  data: string;
  iter: number;
}

export const BACKUP_EXTENSION = '.1key';

export async function createBackup(): Promise<string> {
  const doc = await encryptCurrentItems();
  if (!doc) throw new Error('The vault is locked');
  const file: BackupFile = { format: FORMAT, version: FORMAT_VERSION, created: new Date().toISOString(), salt: doc.salt, iv: doc.iv, data: doc.data, iter: doc.iter };
  return JSON.stringify(file, null, 2);
}

/** Reads a backup file's envelope (nothing is decrypted yet). Returns null if it isn't a 1Key backup. */
export function parseBackup(text: string): BackupFile | null {
  try {
    const file = JSON.parse(text) as Partial<BackupFile>;
    const ok = file.format === FORMAT && typeof file.salt === 'string' && typeof file.iv === 'string' && typeof file.data === 'string';
    return ok ? { ...(file as BackupFile), iter: Number(file.iter) || 0 } : null;
  } catch {
    return null;
  }
}

export interface RestorePlan {
  /** items to add (new ids where an id is already taken) */
  items: VaultItem[];
  /** items that are already in the vault, unchanged */
  duplicates: number;
}

/** Decrypts a backup and works out what restoring it would add. Throws if the password is wrong. */
export async function planRestore(file: BackupFile, password: string, entries: VaultItem[]): Promise<RestorePlan> {
  const restored = await decryptBackupItems(file, password);
  const known = new Set(entries.filter(e => !e.deletedAt).map(itemIdentity));
  const ids = new Set(entries.map(e => e.id));
  const items: VaultItem[] = [];
  let duplicates = 0;
  for (const item of restored.filter(e => !e.deletedAt)) {
    const identity = itemIdentity(item);
    if (known.has(identity)) {
      duplicates++;
      continue;
    }
    known.add(identity);
    items.push(ids.has(item.id) ? { ...item, id: crypto.randomUUID() } : item);
  }
  return { items, duplicates };
}
