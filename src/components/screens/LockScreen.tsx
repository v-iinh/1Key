import type { User } from 'firebase/auth';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { UnlockResult } from '../../hooks/useSession';
import { passwordStrength, STRENGTH_LABELS } from '../../lib/password';
import { Brand } from '../common/Brand';
import { Icon } from '../common/Icon';
import { FeatureList, GateHero, type Feature } from './GateHero';

const UNLOCK_FEATURES: Feature[] = [
  { icon: 'shield', title: 'Decrypted only here', text: 'Your items are decrypted in this browser tab and never sent anywhere in readable form.' },
  { icon: 'lock', title: 'Locks itself', text: 'After 5 minutes without activity, or straight away with Esc.' },
  { icon: 'key', title: 'Slow to guess', text: 'Your master password is stretched 600,000 times before it becomes the key, so guessing it is slow.' },
];

const CREATE_FEATURES: Feature[] = [
  { icon: 'words', title: 'Use a passphrase', text: 'Four or more random words are easier to remember and harder to crack than a short, complex password.' },
  { icon: 'unique', title: 'Make it unique', text: 'Don’t reuse a password from another site or service.' },
  { icon: 'alert', title: 'It can’t be reset', text: 'Nobody can recover it, including 1Key. Write it down and keep it somewhere safe.' },
];

interface LockScreenProps {
  user: User | null;
  /** false while creating a brand-new vault */
  hasVault: boolean;
  onUnlock: (password: string, confirm: string) => Promise<UnlockResult>;
  onSignOut: () => void;
}

/** Unlock an existing vault, or create one with a new master password. */
export function LockScreen({ user, hasVault, onUnlock, onSignOut }: LockScreenProps) {
  const creating = !hasVault;
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const strength = passwordStrength(password);
  const email = user?.email ?? '';

  useEffect(() => passwordRef.current?.focus(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await onUnlock(password, confirm);
      if (result.error) {
        setError(result.error);
        if (result.waitMs) await new Promise(resolve => setTimeout(resolve, result.waitMs));
      }
    } finally {
      setBusy(false);
    }
  }

  const revealLabel = reveal ? 'Hide password' : 'Show password';

  return (
    <section id="lock" className="gate split">
      <GateHero
        titleId="lockHeroTitle"
        textId="lockHeroText"
        title={creating ? 'Create your vault.' : 'Welcome back.'}
        text={creating
          ? 'Your master password is the one password you’ll need to remember. Everything else lives in your vault.'
          : 'Your vault is locked on this device. Only your master password can open it.'}
      >
        <FeatureList features={UNLOCK_FEATURES} id="featsUnlock" hidden={creating} />
        <FeatureList features={CREATE_FEATURES} id="featsCreate" hidden={!creating} />
      </GateHero>
      <div className="gate-main">
        <form className="gatecard" id="lockForm" autoComplete="off" onSubmit={submit}>
          <Brand narrowOnly />
          <h1 id="lockTitle">{creating ? 'Create your vault' : 'Unlock your vault'}</h1>
          <p className="sub" id="lockSub">
            {creating
              ? 'Choose a master password. It encrypts your vault on this device, and it can’t be recovered if you forget it, so pick one you’ll remember.'
              : 'Enter your master password to decrypt your vault on this device.'}
          </p>
          <div className="whochip" id="lockWho">
            <span className="avatar" id="lockAvatar" aria-hidden="true">{(email[0] ?? '?').toUpperCase()}</span>
            <span className="whochip-t"><b id="lockEmail">{email || 'Signed in'}</b><span>Google account</span></span>
          </div>
          <label htmlFor="mp" id="mpLabel">{creating ? 'New master password' : 'Master password'}</label>
          <div className="reveal">
            <input
              id="mp"
              ref={passwordRef}
              type={reveal ? 'text' : 'password'}
              autoComplete="off"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button
              className="icon eye"
              type="button"
              id="mpEye"
              aria-label={revealLabel}
              title={revealLabel}
              onClick={() => {
                setReveal(r => !r);
                passwordRef.current?.focus();
              }}
            >
              <Icon name="eye" />
            </button>
          </div>
          <div className={creating ? 'meter' : 'meter hidden'} id="mpMeter" aria-live="polite" data-s={strength || undefined}>
            <span className="meter-bar"><i /><i /><i /><i /></span>
            <span className="meter-t" id="mpMeterT">{STRENGTH_LABELS[strength]}</span>
          </div>
          <div id="confirmWrap" className={creating ? undefined : 'hidden'}>
            <label htmlFor="mp2">Confirm master password</label>
            <input id="mp2" type="password" autoComplete="off" required={creating} value={confirm} onChange={e => setConfirm(e.target.value)} />
          </div>
          <button className="btn full" id="lockBtn" type="submit" disabled={busy}>
            {busy ? (
              <><span className="spin" aria-hidden="true" />{creating ? 'Creating vault…' : 'Unlocking…'}</>
            ) : (
              <><Icon name={creating ? 'check' : 'unlock'} w={creating ? 3 : undefined} /><span>{creating ? 'Create vault' : 'Unlock'}</span></>
            )}
          </button>
          <p className="err" id="lockErr" role="alert">{error}</p>
          <button type="button" className="linkbtn" id="signOutBtn" onClick={onSignOut}>
            <Icon name="signOut" /><span>Not you? Sign out</span>
          </button>
        </form>
        <p className="legal">1Key locks itself after 5 minutes without activity.</p>
      </div>
    </section>
  );
}
