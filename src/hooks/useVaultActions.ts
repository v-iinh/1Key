import { useCallback } from 'react';
import { logActivity } from '../lib/activity';
import { buildCsv, downloadText } from '../lib/csv';
import { folderOf, folderStats, isArchivedMode, toggled } from '../lib/filters';
import { groupKey, purgeTime, TYPES, typeOf, type VaultItem } from '../lib/items';
import { plural } from '../lib/text';
import { toast } from '../lib/toast';
import { saveEntries, vaultStore } from '../lib/vault/vaultStore';
import { useVaultUI } from '../state/vaultUI';

const today = () => new Date().toISOString().slice(0, 10);
/** “GitHub”, for activity messages */
const named = (item: VaultItem) => `“${item.subject.trim()}”`;
/** “GitHub” for one item, “3 items” for several */
const nameOrCount = (items: VaultItem[]) => (items.length === 1 ? named(items[0]) : plural(items.length, 'item', 'items'));

/** Everything that changes the vault. Each action saves (encrypted) and says what happened. */
export function useVaultActions() {
  const ui = useVaultUI();
  const { view, filters, setFilters, setSelecting, setView, closeDialog } = ui;
  const current = () => vaultStore.get();

  const exportItems = useCallback((list: VaultItem[], suffix = '') => {
    downloadText(buildCsv(list), `1key-export${suffix}-${today()}.csv`);
    const archived = list.filter(e => e.archived).length;
    const folderCount = new Set(list.map(e => e.folder).filter(Boolean)).size;
    const extra = [archived ? `${archived} archived` : '', folderCount ? plural(folderCount, 'folder', 'folders') : ''].filter(Boolean).join(' and ');
    toast(`Exported ${plural(list.length, 'item', 'items')}${extra ? ` (with ${extra})` : ''}`);
    logActivity(`Exported ${plural(list.length, 'item', 'items')} to CSV${suffix ? ` (folder ${suffix.slice(1)})` : ''}`, 'download');
  }, []);

  /** Archive or restore one item (from its Settings). */
  const setArchived = useCallback(async (item: VaultItem, on: boolean) => {
    const ok = await saveEntries(current().map(e => (e.id === item.id ? withArchived(e, on) : e)));
    if (!ok) return;
    logActivity(`${on ? 'Archived' : 'Restored'} ${TYPES[typeOf(item)].noun} ${named(item)}`, on ? 'archive' : 'restore');
    const folder = folderOf(view);
    if (on) toast(item.folder ? (folder ? 'Archived. Filter by Archived to see it here' : `Archived. Still in ${item.folder}`) : 'Archived');
    else toast(item.folder && !folder ? `Restored to ${item.folder}` : 'Restored');
  }, [view]);

  /** Deleting moves items to the Trash; they're removed for good after TRASH_DAYS. */
  const trashItems = useCallback(async (ids: Set<string>): Promise<boolean> => {
    const now = Date.now();
    const moved = current().filter(e => ids.has(e.id) && !e.deletedAt);
    const ok = await saveEntries(current().map(e => (ids.has(e.id) && !e.deletedAt ? { ...e, deletedAt: now } : e)));
    if (ok && moved.length) logActivity(`Moved ${nameOrCount(moved)} to Trash`, 'trash');
    return ok;
  }, []);

  const deleteItem = useCallback(async (id: string) => {
    if (await trashItems(new Set([id]))) toast('Moved to Trash');
  }, [trashItems]);

  /** Move several items (a whole tile) to the Trash. */
  const moveToTrash = useCallback(async (ids: Set<string>) => {
    if (await trashItems(ids)) toast(ids.size === 1 ? 'Moved to Trash' : `Moved ${plural(ids.size, 'item', 'items')} to Trash`);
  }, [trashItems]);

  /** Recovery codes: mark one used, or unused again. Saves straight away. */
  const setCodeUsed = useCallback(async (item: VaultItem, code: string, used: boolean) => {
    const fresh = current().find(e => e.id === item.id);
    if (!fresh) return;
    const set = new Set((fresh.fields?.used ?? '').split('\n').filter(Boolean));
    if (used) set.add(code);
    else set.delete(code);
    const fields = { ...(fresh.fields ?? {}), used: [...set].join('\n') };
    if (!fields.used) delete (fields as Record<string, string>).used;
    if (!(await saveEntries(current().map(e => (e.id === item.id ? { ...e, fields } : e))))) return;
    logActivity(`${used ? 'Used' : 'Unmarked'} a recovery code for ${named(item)}`, 'codes');
  }, []);

  /** Archive or restore every item in a tile (from the right-click menu). */
  const archiveItems = useCallback(async (items: VaultItem[], on: boolean) => {
    if (items.length === 1) return setArchived(items[0], on);
    const ids = new Set(items.filter(e => !!e.archived !== on).map(e => e.id));
    if (!ids.size) return;
    if (!(await saveEntries(current().map(e => (ids.has(e.id) ? withArchived(e, on) : e))))) return;
    logActivity(`${on ? 'Archived' : 'Restored'} ${nameOrCount(items)}`, on ? 'archive' : 'restore');
    toast(`${on ? 'Archived' : 'Restored'} ${plural(ids.size, 'item', 'items')}`);
  }, [setArchived]);

  /** Trash: put items back where they were. */
  const restoreFromTrash = useCallback(async (ids: Set<string>) => {
    const items = current().filter(e => ids.has(e.id) && e.deletedAt);
    if (!items.length) return;
    const ok = await saveEntries(current().map(e => (ids.has(e.id) ? withoutDeleted(e) : e)));
    if (ui.selecting) setSelecting(false);
    if (!ok) return;
    logActivity(`Restored ${nameOrCount(items)} from Trash`, 'restore');
    toast(`Restored ${plural(items.length, 'item', 'items')}`);
  }, [setSelecting, ui.selecting]);

  /** Trash: delete for good, now. */
  const deleteForever = useCallback(async (ids: Set<string>) => {
    const items = current().filter(e => ids.has(e.id) && e.deletedAt);
    if (!items.length) return;
    const ok = await saveEntries(current().filter(e => !(ids.has(e.id) && e.deletedAt)));
    if (ui.selecting) setSelecting(false);
    if (!ok) return;
    logActivity(`Deleted ${nameOrCount(items)} for good`, 'trash');
    toast(`Deleted ${plural(items.length, 'item', 'items')} for good`);
  }, [setSelecting, ui.selecting]);

  const emptyTrash = useCallback(async () => {
    const trashed = current().filter(e => e.deletedAt);
    if (!trashed.length) return;
    if (!(await saveEntries(current().filter(e => !e.deletedAt)))) return;
    logActivity(`Emptied the Trash (${plural(trashed.length, 'item', 'items')})`, 'trash');
    toast('Trash emptied');
  }, []);

  /** Removes items that have been in the Trash longer than TRASH_DAYS. Quiet unless something was removed. */
  const purgeTrash = useCallback(async () => {
    const now = Date.now();
    const expired = current().filter(e => e.deletedAt && purgeTime(e) <= now);
    if (!expired.length) return;
    if (await saveEntries(current().filter(e => !(e.deletedAt && purgeTime(e) <= now)))) {
      logActivity(`${plural(expired.length, 'item was', 'items were')} in the Trash for a week and ${expired.length === 1 ? 'was' : 'were'} deleted for good`, 'trash');
    }
  }, []);

  /** Select mode: archive the picked items, or restore them on an archived page. */
  const archivePicked = useCallback(async () => {
    const on = !isArchivedMode(view, filters);
    const changed = current().filter(e => ui.picked.has(e.id) && !!e.archived !== on);
    if (!changed.length) return;
    const ids = new Set(changed.map(e => e.id));
    const ok = await saveEntries(current().map(e => (ids.has(e.id) ? withArchived(e, on) : e)));
    setSelecting(false);
    if (!ok) return;
    logActivity(`${on ? 'Archived' : 'Restored'} ${nameOrCount(changed)}`, on ? 'archive' : 'restore');
    const folders = [...new Set(changed.map(e => e.folder).filter(Boolean))];
    const where = folders.length === 1 && !folderOf(view) ? `${on ? '. Still in ' : ' to '}${folders[0]}` : '';
    toast(`${on ? 'Archived ' : 'Restored '}${plural(changed.length, 'item', 'items')}${where}`);
  }, [view, filters, ui.picked, setSelecting]);

  const deletePicked = useCallback(async () => {
    const count = ui.picked.size;
    const ok = await trashItems(new Set(ui.picked));
    setSelecting(false);
    if (ok) toast(`Moved ${plural(count, 'item', 'items')} to Trash`);
  }, [ui.picked, setSelecting, trashItems]);

  /** Put items in a folder, or take them out (name = null). */
  const moveToFolder = useCallback(async (ids: string[], name: string | null) => {
    const set = new Set(ids);
    closeDialog();
    const ok = await saveEntries(current().map(e => (set.has(e.id) ? withFolder(e, name) : e)));
    if (ui.selecting) setSelecting(false);
    if (!ok) return;
    const items = current().filter(e => set.has(e.id));
    logActivity(name ? `Moved ${nameOrCount(items)} to the folder “${name}”` : `Took ${nameOrCount(items)} out of their folder`, 'folder');
    toast(name ? `Moved ${plural(set.size, 'item', 'items')} to ${name}` : `Removed ${plural(set.size, 'item', 'items')} from their folder`);
  }, [closeDialog, setSelecting, ui.selecting]);

  /** Icon and color belong to a name: every item with that name changes together. */
  const setLook = useCallback(async (key: string, icon: string, color: string) => {
    closeDialog();
    const ok = await saveEntries(current().map(e => (groupKey(e) === key ? { ...e, icon, color } : e)));
    if (!ok) return;
    const item = current().find(e => groupKey(e) === key);
    if (item) logActivity(`Changed the icon and color of ${named(item)}`, 'image');
    toast('Icon and color saved');
  }, [closeDialog]);

  /** Mark one item of a name as the primary (shown first), or clear it. */
  const setPrimary = useCallback(async (item: VaultItem, peers: VaultItem[]) => {
    const selected = !item.primary;
    const peerIds = new Set(peers.map(p => p.id));
    ui.setOpenAccount(selected ? item.id : false);
    const ok = await saveEntries(current().map(e => (peerIds.has(e.id) ? { ...e, primary: selected && e.id === item.id } : e)));
    if (!ok) ui.setOpenAccount(null);
    else toast(selected ? 'Primary updated' : 'Primary cleared');
  }, [ui]);

  /** Save the add/edit form. Opens the item's details afterwards. */
  const saveItem = useCallback(async (editing: VaultItem | undefined, data: Omit<VaultItem, 'id'>) => {
    let item: VaultItem = editing ? { ...editing, ...data } : { id: crypto.randomUUID(), ...data };
    // An item joining a name takes that name's look.
    const sibling = current().find(a => a.id !== item.id && groupKey(a) === groupKey(item) && (a.icon || a.color));
    if (sibling) item = { ...item, icon: sibling.icon ?? '', color: sibling.color ?? '' };
    const folder = folderOf(view);
    if (!item.folder && folder) item = { ...item, folder };
    const next = editing ? current().map(e => (e.id === item.id ? item : e)) : [...current(), item];

    closeDialog();
    const target = item.archived ? 'archived' : view === 'all' || folder ? view : 'all';
    if (view !== target) setView(target);
    ui.setQuery('');
    const ok = await saveEntries(next);
    ui.openSheet(groupKey(item));
    ui.setOpenAccount(item.id);
    // (a failed save already explained itself in a toast; don't cover it with "saved")
    if (!ok) return;
    logActivity(`${editing ? 'Edited' : 'Added'} ${TYPES[typeOf(item)].noun} ${named(item)}`, editing ? 'edit' : 'plus');
    toast(`${TYPES[typeOf(item)].label} saved`);
  }, [view, closeDialog, setView, ui]);

  const renameFolder = useCallback(async (from: string, to: string) => {
    closeDialog();
    if (to === from) return;
    const target = ui.folders.find(f => f.toLowerCase() === to.toLowerCase() && f !== from) ?? to;
    const ok = await saveEntries(current().map(e => (e.folder === from ? { ...e, folder: target } : e)));
    setView(`folder:${target}`);
    if (!ok) return;
    logActivity(target === to ? `Renamed the folder “${from}” to “${to}”` : `Merged the folder “${from}” into “${target}”`, 'folder');
    toast(target === to ? 'Folder renamed' : `Merged into ${target}`);
  }, [closeDialog, setView, ui.folders]);

  const mergeFolders = useCallback(async (to: string, sources: Set<string>) => {
    closeDialog();
    const moved = current().filter(e => e.folder && sources.has(e.folder)).length;
    const ok = await saveEntries(current().map(e => (e.folder && sources.has(e.folder) ? { ...e, folder: to } : e)));
    setView(`folder:${to}`);
    if (!ok) return;
    logActivity(`Merged ${[...sources].map(f => `“${f}”`).join(', ')} into the folder “${to}”`, 'folder');
    toast(`Merged ${plural(moved, 'item', 'items')} from ${plural(sources.size, 'folder', 'folders')} into ${to}`);
  }, [closeDialog, setView]);

  const restoreFolderArchived = useCallback(async (folder: string) => {
    closeDialog();
    const { archived } = folderStats(current(), folder);
    const ids = new Set(archived.map(e => e.id));
    setFilters(f => ({ ...f, flags: toggled(f.flags, 'archived', false) }));
    const ok = await saveEntries(current().map(e => (ids.has(e.id) ? withArchived(e, false) : e)));
    if (!ok) return;
    logActivity(`Restored ${plural(archived.length, 'archived item', 'archived items')} in the folder “${folder}”`, 'restore');
    toast(`Restored ${plural(archived.length, 'item', 'items')} to ${folder}`);
  }, [closeDialog, setFilters]);

  /** Deleting a folder keeps its items. */
  const deleteFolder = useCallback(async (folder: string) => {
    closeDialog();
    const ok = await saveEntries(current().map(e => (e.folder === folder ? withFolder(e, null) : e)));
    setView('all');
    if (!ok) return;
    logActivity(`Deleted the folder “${folder}” (its items were kept)`, 'folderOut');
    toast('Folder deleted. Its items are still in All items.');
  }, [closeDialog, setView]);

  /** Adds imported items. A name that had no look picks up the one from the file. Reverts if the save fails. */
  const importItems = useCallback(async (pending: VaultItem[], source: 'csv' | 'backup' = 'csv'): Promise<boolean> => {
    const before = current();
    const withLooks = before.map(e => {
      if (e.icon || e.color) return e;
      const from = pending.find(p => (p.icon || p.color) && groupKey(p) === groupKey(e));
      return from ? { ...e, icon: from.icon, color: from.color } : e;
    });
    if (!(await saveEntries([...withLooks, ...pending]))) {
      vaultStore.set(before);
      return false;
    }
    const what = plural(pending.length, 'item', 'items');
    toast(source === 'backup' ? `Restored ${what} from the backup` : `Imported ${what}`);
    logActivity(source === 'backup' ? `Restored ${what} from an encrypted backup` : `Imported ${what} from CSV`, 'upload');
    return true;
  }, []);

  /** Deletes every item. Reverts if the save fails. */
  const wipeVault = useCallback(async (): Promise<boolean> => {
    const before = current();
    if (!(await saveEntries([]))) {
      vaultStore.set(before);
      return false;
    }
    setSelecting(false);
    toast(`Deleted ${plural(before.length, 'item', 'items')}`);
    logActivity(`Deleted all ${plural(before.length, 'item', 'items')} in the vault`, 'trash');
    return true;
  }, [setSelecting]);

  return {
    exportItems, setArchived, archiveItems, setCodeUsed, deleteItem, moveToTrash, restoreFromTrash, deleteForever, emptyTrash, purgeTrash, archivePicked, deletePicked, moveToFolder, setLook, setPrimary, saveItem,
    renameFolder, mergeFolders, restoreFolderArchived, deleteFolder, importItems, wipeVault,
  };
}

function withArchived(item: VaultItem, on: boolean): VaultItem {
  if (on) return { ...item, archived: true };
  const { archived: _archived, ...rest } = item;
  void _archived;
  return rest;
}

function withoutDeleted(item: VaultItem): VaultItem {
  const { deletedAt: _deletedAt, ...rest } = item;
  void _deletedAt;
  return rest;
}

function withFolder(item: VaultItem, folder: string | null): VaultItem {
  if (folder) return { ...item, folder };
  const { folder: _folder, ...rest } = item;
  void _folder;
  return rest;
}
