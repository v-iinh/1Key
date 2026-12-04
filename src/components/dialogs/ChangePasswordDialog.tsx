import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react';
import { logActivity } from '../../lib/activity';
import { notify } from '../../lib/notices';
import { passwordStrength, STRENGTH_LABELS } from '../../lib/password';
import { toast } from '../../lib/toast';
import { changeMasterPassword } from '../../lib/vault/vaultStore';
import { useVaultUI } from '../../state/vaultUI';
import { Button, IconButton } from '../common/Buttons';
import { DialogHeader, Modal } from '../common/Modal';

function PasswordInput({ id, value, onChange, inputRef }: { id: string; value: string; onChange: (v: string) => void; inputRef?: Ref<HTMLInputElement> }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="reveal">
      <input id={id} ref={inputRef} type={shown ? 'text' : 'password'} autoComplete="off" value={value} onChange={e => onChange(e.target.value)} />
      <IconButton icon={shown ? 'eyeOff' : 'eye'} label={shown ? 'Hide password' : 'Show password'} extraClass="eye" onClick={() => setShown(s => !s)} />
    </div>
  );
}

/** Re-encrypts the vault with a new master password, in one save. */
export function ChangePasswordDialog() {
  const ui = useVaultUI();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const currentRef = useRef<HTMLInputElement>(null);
  const strength = passwordStrength(next);
  const back = () => ui.openDialog({ kind: 'settings' });

  useEffect(() => currentRef.current?.focus(), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!current) return setError('Enter your current master password.');
    if (next.length < 8) return setError('Use at least 8 characters for the new password.');
    if (next !== confirm) return setError('The new passwords do not match.');
    if (next === current) return setError('The new password is the same as the current one.');
    setBusy(true);
    const result = await changeMasterPassword(current, next);
    setBusy(false);
    if (result === 'wrong') return setError('Your current master password is wrong.');
    if (result === 'failed') return setError('The password wasn’t changed. Nothing was lost; try again.');
    ui.closeDialog();
    toast('Master password changed');
    logActivity('Changed the master password', 'key');
    notify('info', 'Master password changed', 'Other devices will ask for the new password the next time they unlock.');
  };

  return (
    <Modal id="changePw" titleId="changePwTitle" compact onClose={ui.closeDialog} keepOnceTyped>
      <form id="changePwForm" method="dialog" autoComplete="off" onSubmit={e => void submit(e)}>
        <DialogHeader titleId="changePwTitle" title="Change master password" subtitleId="changePwSub" closeId="closeChangePw" onClose={back}
          subtitle="Your vault is re-encrypted with the new password in one save. There’s no way to recover a forgotten one." />
        <div className="db">
          <h4 className="glabel">Current</h4>
          <div className="group">
            <div className="srow stack">
              <label htmlFor="pwCurrent">Current master password</label>
              <PasswordInput id="pwCurrent" value={current} onChange={setCurrent} inputRef={currentRef} />
            </div>
          </div>
          <h4 className="glabel">New</h4>
          <div className="group">
            <div className="srow stack">
              <label htmlFor="pwNew">New master password</label>
              <PasswordInput id="pwNew" value={next} onChange={setNext} />
              <div className="meter" aria-live="polite" data-s={strength || undefined}>
                <span className="meter-bar"><i /><i /><i /><i /></span>
                <span className="meter-t">{STRENGTH_LABELS[strength]}</span>
              </div>
              <label htmlFor="pwConfirm">Confirm new password</label>
              <PasswordInput id="pwConfirm" value={confirm} onChange={setConfirm} />
              <p className="hint">Other devices will ask for the new password the next time they unlock. Encrypted backups keep the password they were made with.</p>
            </div>
          </div>
          <p className="err" role="alert">{error}</p>
        </div>
        <div className="df">
          <Button variant="ghost" icon="x" onClick={back}>Cancel</Button>
          <Button type="submit" icon="check" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</Button>
        </div>
      </form>
    </Modal>
  );
}
