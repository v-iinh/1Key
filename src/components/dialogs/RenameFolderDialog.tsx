import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { folderOf } from '../../lib/filters';
import { cleanName } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Button } from '../common/Buttons';
import { DialogHeader, Modal } from '../common/Modal';

/** Rename the current folder. Renaming to an existing folder merges the two. */
export function RenameFolderDialog() {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const folder = folderOf(ui.view) ?? '';
  const [name, setName] = useState(folder);
  const inputRef = useRef<HTMLInputElement>(null);
  const clean = cleanName(name);
  const clash = ui.folders.find(f => f !== folder && f.toLowerCase() === clean.toLowerCase());
  const backToSettings = () => ui.openDialog({ kind: 'folderSettings' });

  useEffect(() => inputRef.current?.select(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!clean) {
      inputRef.current?.setCustomValidity('Name the folder.');
      inputRef.current?.reportValidity();
      return;
    }
    void actions.renameFolder(folder, clean);
  };

  return (
    <Modal id="frename" titleId="frenameTitle" compact onClose={ui.closeDialog} keepOnceTyped>
      <form id="frenameForm" method="dialog" autoComplete="off" onSubmit={submit}>
        <DialogHeader titleId="frenameTitle" title="Rename folder" subtitleId="frenameSub" subtitle={`Currently “${folder}”`} closeId="closeFrename" onClose={backToSettings} />
        <div className="db">
          <div className="group">
            <div className="srow stack">
              <label htmlFor="fsetName">Folder name</label>
              <input id="fsetName" ref={inputRef} maxLength={40} value={name} onChange={e => { e.target.setCustomValidity(''); setName(e.target.value); }} />
            </div>
          </div>
          <p className="hint" id="frenameHint">{clash ? `A folder named “${clash}” already exists, so the two will merge.` : ''}</p>
        </div>
        <div className="df">
          <Button variant="ghost" id="cancelFrename" icon="x" onClick={backToSettings}>Cancel</Button>
          <Button type="submit" id="fsetSave" icon="check" disabled={!clean || clean === folder}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}
