import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { cleanName, plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { ChoiceRow } from '../common/ChoiceRow';
import { DialogHeader, Modal } from '../common/Modal';

/** Put items in a folder (an existing one or a new one), or take them out. */
export function MoveFolderDialog({ ids }: { ids: string[] }) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const [name, setName] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const items = ui.entries.filter(e => ids.includes(e.id));
  const current = [...new Set(items.map(e => e.folder).filter(Boolean))];
  const archived = items.filter(e => e.archived).length;
  const hasFolders = ui.folders.length > 0;

  useEffect(() => nameRef.current?.setCustomValidity(''), [name]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = cleanName(name);
    if (!clean) {
      nameRef.current?.setCustomValidity('Name the folder.');
      nameRef.current?.reportValidity();
      return;
    }
    const existing = ui.folders.find(f => f.toLowerCase() === clean.toLowerCase());
    void actions.moveToFolder(ids, existing ?? clean);
  };

  const subtitle = `Move ${plural(ids.length, 'item', 'items')} into a folder.${archived ? ' Archived items stay archived and show in the folder under Archived.' : ' They stay in All items too.'}`;

  return (
    <Modal id="folderDlg" titleId="folderTitle" compact onClose={ui.closeDialog} keepOnceTyped>
      <form id="folderForm" method="dialog" autoComplete="off" onSubmit={submit}>
        <DialogHeader titleId="folderTitle" title="Move to folder" subtitleId="folderSub" subtitle={subtitle} closeId="closeFolder" onClose={ui.closeDialog} />
        <div className="db">
          <div id="folderPickSec" className={hasFolders ? undefined : 'hidden'}>
            <h4 className="glabel">Your folders</h4>
            <div className="flist" id="folderPick">
              {ui.folders.map(folder => (
                <ChoiceRow key={folder} icon="folder" label={folder}
                  value={String(ui.entries.filter(e => !e.archived && e.folder === folder).length)}
                  aria-current={current.length === 1 && current[0] === folder ? 'true' : undefined}
                  onClick={() => void actions.moveToFolder(ids, folder)} />
              ))}
            </div>
          </div>
          <h4 className="glabel" id="folderNameLabel">{hasFolders ? 'Or create a new folder' : 'Create a folder'}</h4>
          <div className="group">
            <div className="srow">
              <label className="sr" htmlFor="folderName">Folder name</label>
              <input id="folderName" ref={nameRef} maxLength={40} placeholder="Folder name, e.g. School" value={name} onChange={e => setName(e.target.value)} />
              <Button type="submit" variant="sm" id="folderCreate" icon="folderPlus">Create</Button>
            </div>
          </div>
        </div>
        <div className="df">
          <Button variant="ghost danger-ghost" className={current.length ? 'df-left' : 'df-left hidden'} id="folderUnfile" icon="folderOut"
            onClick={() => void actions.moveToFolder(ids, null)}>
            Remove from folder
          </Button>
          <Button variant="ghost" id="cancelFolder" icon="x" onClick={ui.closeDialog}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
