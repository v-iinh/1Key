import { useRef, useState, type ChangeEvent } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { readCsv } from '../../lib/csv';
import { TYPE_ORDER, TYPES, type VaultItem } from '../../lib/items';
import { notify } from '../../lib/notices';
import { describe, plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Icon, type IconName } from '../common/Icon';
import { DialogHeader, Modal } from '../common/Modal';
import { WipeDialog } from './WipeDialog';

interface ActionRowProps {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  titleId?: string;
  hidden?: boolean;
  sub?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** A settings row that is a button: icon, title + description, and an arrow. */
function ActionRow({ id, icon, title, text, titleId, hidden, sub, disabled, onClick }: ActionRowProps) {
  const className = ['srow action', sub && 'sub', hidden && 'hidden'].filter(Boolean).join(' ');
  return (
    <button className={className} type="button" id={id} disabled={disabled} onClick={onClick}>
      <span className="srow-i"><Icon name={icon} /></span>
      <span className="srow-t"><b id={titleId}>{title}</b><span>{text}</span></span>
      <span className="srow-arrow" aria-hidden="true"><Icon name="arrowRight" w={2} /></span>
    </button>
  );
}

/** A summary of what a CSV file would add. */
function describeImport(items: VaultItem[], dupes: number, empty: number, folders: string[]): string {
  const byType = TYPE_ORDER.map(t => [t, items.filter(e => e.type === t).length] as const).filter(([, n]) => n)
    .map(([t, n]) => plural(n, TYPES[t].noun, TYPES[t].plural.toLowerCase()));
  const skipped = [dupes ? `${plural(dupes, 'duplicate', 'duplicates')} skipped` : '', empty ? `${plural(empty, 'empty row', 'empty rows')} skipped` : ''].filter(Boolean);
  const archived = items.filter(e => e.archived).length;
  const into = [...new Set(items.map(e => e.folder).filter((f): f is string => !!f))];
  const fresh = into.filter(f => !folders.includes(f));
  const where = into.length ? ` into ${into.length === 1 ? `the folder ${into[0]}` : `${into.length} folders`}${fresh.length ? ` (${fresh.length} new)` : ''}` : '';
  const ready = items.length ? `Ready to import ${byType.join(', ')}${archived ? ` (${archived} archived)` : ''}${where}.` : 'Nothing new to import.';
  return ready + (skipped.length ? ` ${skipped.join(', ')}.` : '');
}

/** Import, export or clear the vault. */
export function DatabaseDialog() {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [summary, setSummary] = useState('');
  const [pending, setPending] = useState<VaultItem[]>([]);
  const [wiping, setWiping] = useState(false);
  const count = ui.entries.length;
  const archived = ui.entries.filter(e => e.archived).length;
  const subtitle = count
    ? `${plural(count, 'item', 'items')}${archived ? `, ${archived} archived` : ''}${ui.folders.length ? `, ${plural(ui.folders.length, 'folder', 'folders')}` : ''}`
    : 'Your vault is empty.';

  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setPending([]);
    setSummary('');
    setFileName(file?.name ?? '');
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch (error) {
      setSummary('That file couldn’t be read.');
      notify('error', 'CSV import failed', describe(error));
      return;
    }
    const result = readCsv(text, ui.entries, ui.folders);
    if (result.error) {
      setSummary(result.error);
      notify('warning', 'CSV import: nothing to import', `${file.name}\n${result.error}`);
      return;
    }
    setPending(result.items);
    setSummary(describeImport(result.items, result.dupes, result.empty, ui.folders));
  };

  const importPending = async () => {
    if (pending.length && (await actions.importItems(pending))) ui.closeDialog();
  };

  return (
    <Modal id="dbase" titleId="dbTitle" onClose={ui.closeDialog}>
      <DialogHeader titleId="dbTitle" title="Database" subtitleId="dbSub" subtitle={subtitle} closeId="closeDb" onClose={ui.closeDialog} />
      <div className="db">
        <h4 className="glabel">Transfer</h4>
        <div className="group">
          <ActionRow id="csvPick" icon="upload" title="Import from CSV"
            text="From 1Key, Chrome, Bitwarden, 1Password and most password managers. Items you already have are skipped."
            onClick={() => fileRef.current?.click()} />
          <input type="file" id="csvFile" ref={fileRef} accept=".csv,text/csv" className="hidden" onChange={e => void pickFile(e)} />
          <div className={fileName ? 'srow sub' : 'srow sub hidden'} id="csvBox">
            <span className="srow-i"><Icon name="note" /></span>
            <div className="srow-t"><b id="csvName">{fileName || 'No file chosen'}</b><span id="csvSummary" role="status">{summary}</span></div>
          </div>
          <ActionRow id="csvImport" icon="check" sub hidden={!pending.length} titleId="csvImportTitle"
            title={`Import ${plural(pending.length, 'item', 'items')}`} text="Add these items to your vault." onClick={() => void importPending()} />
          <ActionRow id="csvExport" icon="download" title="Export to CSV" disabled={!count}
            text="Every item, archived ones included. The file isn’t encrypted, so delete it when you’re done."
            onClick={() => actions.exportItems(ui.entries)} />
        </div>
        <h4 className="glabel">Danger zone</h4>
        <div className="flist danger">
          <button className="fitem danger" type="button" id="wipeStart" aria-haspopup="dialog" aria-controls="wipeDlg" disabled={!count} onClick={() => setWiping(true)}>
            <Icon name="trash" />
            <span className="fi-t">Delete all items</span>
          </button>
        </div>
      </div>
      {wiping && (
        <WipeDialog
          onClose={() => {
            setWiping(false);
            document.getElementById('wipeStart')?.focus();
          }}
          onWiped={ui.closeDialog}
        />
      )}
    </Modal>
  );
}
