import { useRef, useState, type ChangeEvent } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { logActivity } from '../../lib/activity';
import { BACKUP_EXTENSION, createBackup, parseBackup, planRestore, type BackupFile, type RestorePlan } from '../../lib/backup';
import { downloadText } from '../../lib/csv';
import { notify } from '../../lib/notices';
import { describe, plural } from '../../lib/text';
import { toast } from '../../lib/toast';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { Icon } from '../common/Icon';
import { ActionRow } from './ActionRow';

const today = () => new Date().toISOString().slice(0, 10);

/** Download an encrypted backup, or restore items from one (asks for the password it was made with). */
export function BackupSection({ onRestored }: { onRestored: () => void }) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [file, setFile] = useState<BackupFile | null>(null);
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    try {
      downloadText(await createBackup(), `1key-backup-${today()}${BACKUP_EXTENSION}`, 'application/json');
      toast(`Encrypted backup of ${plural(ui.entries.length, 'item', 'items')} downloaded`);
      logActivity(`Downloaded an encrypted backup (${plural(ui.entries.length, 'item', 'items')})`, 'shield');
    } catch (error) {
      toast('The backup couldn’t be made.');
      notify('error', 'Encrypted backup failed', describe(error));
    }
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    setPlan(null);
    setPassword('');
    setFile(null);
    setFileName(picked?.name ?? '');
    if (!picked) return;
    const parsed = parseBackup(await picked.text().catch(() => ''));
    setFile(parsed);
    setStatus(parsed
      ? `Made ${new Date(parsed.created).toLocaleDateString(undefined, { dateStyle: 'medium' })}. Enter the master password it was made with.`
      : 'That isn’t a 1Key backup file.');
  };

  const unlock = async () => {
    if (!file || !password || busy) return;
    setBusy(true);
    try {
      const result = await planRestore(file, password, ui.entries);
      setPlan(result);
      setStatus(result.items.length
        ? `Ready to restore ${plural(result.items.length, 'item', 'items')}.${result.duplicates ? ` ${plural(result.duplicates, 'item is', 'items are')} already in your vault.` : ''}`
        : `Everything in this backup is already in your vault${result.duplicates ? ` (${plural(result.duplicates, 'item', 'items')})` : ''}.`);
    } catch {
      setStatus('That password doesn’t open this backup. Use the master password you had when it was made.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!plan?.items.length) return;
    if (await actions.importItems(plan.items, 'backup')) onRestored();
  };

  return (
    <>
      <h4 className="glabel">Encrypted backup</h4>
      <div className="group">
        <ActionRow id="backupDownload" icon="shield" title="Download encrypted backup" disabled={!ui.entries.length}
          text="Every item, encrypted with your master password. Safe to keep anywhere, even if your Firebase project is gone."
          onClick={() => void download()} />
        <ActionRow id="backupPick" icon="upload" title="Restore from a backup"
          text="Adds the items from a 1Key backup that aren’t already in your vault. Nothing is replaced."
          onClick={() => fileRef.current?.click()} />
        <input type="file" ref={fileRef} accept={`${BACKUP_EXTENSION},application/json`} className="hidden" onChange={e => void pick(e)} />
        {fileName && (
          <div className="srow sub" id="backupBox">
            <span className="srow-i"><Icon name="note" /></span>
            <div className="srow-t"><b>{fileName}</b><span role="status">{status}</span></div>
          </div>
        )}
        {file && !plan && (
          <div className="srow sub">
            <label className="sr" htmlFor="backupPw">Backup’s master password</label>
            <input id="backupPw" type="password" autoComplete="off" placeholder="Backup’s master password" value={password}
              onChange={e => setPassword(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void unlock(); } }} />
            <Button variant="sm" icon="unlock" disabled={!password || busy} onClick={() => void unlock()}>{busy ? 'Opening…' : 'Open'}</Button>
          </div>
        )}
        {plan && plan.items.length > 0 && (
          <ActionRow id="backupRestore" icon="check" sub title={`Restore ${plural(plan.items.length, 'item', 'items')}`}
            text="Add them to your vault." onClick={() => void restore()} />
        )}
      </div>
    </>
  );
}
