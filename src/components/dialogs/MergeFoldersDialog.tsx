import { useState } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { folderOf, folderStats, toggled } from '../../lib/filters';
import { plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { ChoiceRow } from '../common/ChoiceRow';
import { DialogHeader, Modal } from '../common/Modal';

/** Pick a destination, then the folders to fold into it. The current folder starts selected. */
export function MergeFoldersDialog() {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const folder = folderOf(ui.view) ?? '';
  const [destination, setDestination] = useState<string | null>(null);
  const [sources, setSources] = useState<ReadonlySet<string>>(() => new Set([folder]));
  const chosen = new Set([...sources].filter(f => f !== destination));
  const size = (f: string) => String(folderStats(ui.entries, f).all.length);
  const backToSettings = () => ui.openDialog({ kind: 'folderSettings' });

  const goLabel = !destination ? 'Choose a destination above'
    : chosen.size ? `Merge ${plural(chosen.size, 'folder', 'folders')} into “${destination}”` : 'Select folders to merge';

  return (
    <Modal id="fmerge" titleId="fmergeTitle" compact onClose={ui.closeDialog}>
      <DialogHeader titleId="fmergeTitle" title="Merge folder" subtitleId="fmergeSub" closeId="closeFmerge" onClose={backToSettings}
        subtitle={`Choose one destination, then select or deselect folders to merge. “${folder}” starts selected.`} />
      <div className="db">
        <h4 className="glabel">Destination</h4>
        <div className="flist" id="fmergeList" role="group" aria-label="Choose a destination">
          {ui.folders.map(f => (
            <ChoiceRow key={f} icon="folder" label={f} value={size(f)} aria-pressed={destination === f} onClick={() => setDestination(f)} />
          ))}
        </div>
        <h4 className="glabel">Folders to merge</h4>
        <div className="flist" id="fmergeSources" role="group" aria-label="Choose folders to merge">
          {ui.folders.filter(f => f !== destination).map(f => (
            <ChoiceRow key={f} icon="folder" label={f} value={size(f)} aria-pressed={sources.has(f)} onClick={() => setSources(s => toggled(s, f))} />
          ))}
        </div>
        <h4 className="glabel">Confirm</h4>
        <div className="flist">
          <ChoiceRow icon="folderPlus" id="fmergeGo" label={goLabel} disabled={!destination || !chosen.size}
            onClick={() => destination && void actions.mergeFolders(destination, chosen)} />
        </div>
      </div>
    </Modal>
  );
}
