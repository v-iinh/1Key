import { CLIPBOARD_CLEAR_SECONDS } from '../../lib/clipboard';
import { useStore } from '../../lib/createStore';
import { auth } from '../../lib/firebase';
import { AUTO_LOCK_CHOICES, autoLockLabel, autoLockStore, setAutoLock } from '../../lib/preferences';
import { useVaultUI } from '../../state/vaultUI';
import { ChoiceRow } from '../common/ChoiceRow';
import { Icon } from '../common/Icon';
import { DialogHeader, Modal } from '../common/Modal';

/** Your account, the master password, and how 1Key protects an unlocked vault on this device. */
export function SettingsDialog() {
  const ui = useVaultUI();
  const autoLock = useStore(autoLockStore);
  const email = auth.currentUser?.email ?? '';

  return (
    <Modal id="settings" titleId="settingsTitle" compact onClose={ui.closeDialog}>
      <DialogHeader titleId="settingsTitle" title="Settings" subtitleId="settingsSub" subtitle="Your account and how this vault is protected." closeId="closeSettings" onClose={ui.closeDialog} />
      <div className="db">
        <h4 className="glabel">Account</h4>
        <div className="group">
          <div className="srow account">
            <span className="avatar" id="avatar" aria-hidden="true">{(email[0] ?? '?').toUpperCase()}</span>
            <div className="srow-t"><b id="who">{email || 'Signed in'}</b><span>Google account. Only this account can open the vault.</span></div>
          </div>
        </div>

        <h4 className="glabel">Security</h4>
        <div className="flist">
          <ChoiceRow icon="key" label="Change master password" onClick={() => ui.openDialog({ kind: 'changePassword' })} />
        </div>
        <div className="group settings-rows">
          <div className="srow">
            <span className="srow-i"><Icon name="lock" /></span>
            <div className="srow-t">
              <b>Auto-lock</b>
              <span>Locks after {autoLockLabel(autoLock)} without activity, or straight away with Esc. Set for this device.</span>
            </div>
            <div className="mini" role="radiogroup" aria-label="Auto-lock after">
              {AUTO_LOCK_CHOICES.map(m => (
                <button key={m} type="button" role="radio" aria-checked={autoLock === m} aria-pressed={autoLock === m}
                  aria-label={autoLockLabel(m)} onClick={() => setAutoLock(m)}>
                  {m === 60 ? '1 h' : `${m} min`}
                </button>
              ))}
            </div>
          </div>
          <div className="srow">
            <span className="srow-i"><Icon name="copy" /></span>
            <div className="srow-t">
              <b>Clipboard</b>
              <span>Copied passwords and hidden fields are wiped from the clipboard after {CLIPBOARD_CLEAR_SECONDS} seconds, and when the vault locks.</span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
