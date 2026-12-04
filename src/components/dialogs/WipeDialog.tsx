import { useEffect, useRef, useState } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { ChoiceRow } from '../common/ChoiceRow';
import { DialogHeader, Modal } from '../common/Modal';

/** Deleting everything needs this sentence typed, so it can't happen by accident. */
const SENTENCE = 'I understand this will permanently delete all of my items.';
/** Capitals, spacing, curly or straight apostrophes and the final period don't matter. */
const normalize = (v: string) => v.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim().replace(/\.$/, '');

interface WipeDialogProps {
  onClose: () => void;
  /** called after everything was deleted */
  onWiped: () => void;
}

export function WipeDialog({ onClose, onWiped }: WipeDialogProps) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const [typed, setTyped] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const count = ui.entries.length + ui.trash.length;
  const archived = ui.entries.filter(e => e.archived).length;
  const matches = count > 0 && normalize(typed) === normalize(SENTENCE);

  useEffect(() => {
    if (count) inputRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only when the dialog opens

  const wipe = async () => {
    if (!matches) return;
    if (await actions.wipeVault()) onWiped();
  };

  const info = count
    ? `Removes ${plural(count, 'item', 'items')}${archived ? `, including ${archived} archived,` : ''}${ui.trash.length ? `${archived ? '' : ','} and the Trash` : ''} from this device and Firebase. This can’t be undone.`
    : 'Your vault is already empty.';

  return (
    <Modal id="wipeDlg" titleId="wipeTitle" compact onClose={onClose} keepOnceTyped>
      <DialogHeader titleId="wipeTitle" title="Delete all items" subtitleId="wipeInfo" subtitle={info} closeId="closeWipe" onClose={onClose} />
      <div className="db">
        <h4 className="glabel">Before you continue</h4>
        <div className="flist">
          <ChoiceRow icon="download" id="wipeExport" label="Export a backup first" value="CSV" onClick={() => actions.exportItems(ui.entries)} />
        </div>
        <h4 className="glabel">Confirm</h4>
        <div className="group">
          <div className="srow stack">
            <label htmlFor="wipeText">Type this sentence to confirm</label>
            <p className="phrase" id="wipePhrase">{SENTENCE}</p>
            <input
              id="wipeText"
              ref={inputRef}
              className={matches ? 'match' : undefined}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Type the sentence above"
              disabled={!count}
              value={typed}
              onChange={e => setTyped(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && matches) {
                  e.preventDefault();
                  void wipe();
                }
              }}
            />
            <p className="hint" id="wipeHint">Capital letters and the final period don’t matter.</p>
          </div>
        </div>
        <h4 className="glabel">Danger zone</h4>
        <div className="flist danger">
          <ChoiceRow icon="trash" danger id="wipeBtn" label="Delete everything" value={<span id="wipeCount">{plural(count, 'item', 'items')}</span>}
            disabled={!matches} onClick={() => void wipe()} />
        </div>
      </div>
    </Modal>
  );
}
