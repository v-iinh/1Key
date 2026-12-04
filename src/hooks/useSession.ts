import { GoogleAuthProvider, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { getDoc } from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { allowedEmail, KEY_ITERATIONS } from '../config';
import { loadActivity, logActivity } from '../lib/activity';
import { auth, vaultRef } from '../lib/firebase';
import { notify } from '../lib/notices';
import { describe, errorCode, plural } from '../lib/text';
import { clearClipboardNow } from '../lib/clipboard';
import { clearVaultCache, readCachedVault } from '../lib/vault/sessionCache';
import { toVaultDoc } from '../lib/vault/types';
import { applyRemoteUpdate, createVault, forgetVault, getRemote, isUnlocked, setRemote, unlockVault } from '../lib/vault/vaultStore';

export type Screen = 'boot' | 'signin' | 'lock' | 'vault';

export interface UnlockResult {
  error: string;
  waitMs?: number;
}

const SLOW_MS = 10_000;
const DENIED_MESSAGE = 'Firestore denied access. Check the signed-in Google account and ensure the latest rules are deployed to the configured Firebase project.';

/** The sign-in error shown to you, with Firebase's code so the cause can be looked up. */
function signInFailure(error: unknown): string {
  const code = errorCode(error);
  return `Google sign-in failed${code ? ` (${code})` : ''}. Try again.`;
}

/**
 * Locking wipes any copied secret from the clipboard, forgets the key and reloads, so nothing decrypted survives
 * in memory. You stay signed in to Google, so unlocking again only needs the master password.
 */
export function lockNow(): void {
  forgetVault();
  void clearClipboardNow().finally(() => location.reload());
}

/**
 * Where the app is (loading, sign-in, unlock, vault) and the steps between: Google sign-in, loading the encrypted
 * vault (from this tab's cache first, then Firestore), and unlocking or creating it with the master password.
 */
export function useSession() {
  const [screen, setScreen] = useState<Screen>('boot');
  const [bootMessage, setBootMessage] = useState('Starting up');
  const [bootSlow, setBootSlow] = useState(false);
  const [signInError, setSignInError] = useState('');
  const [user, setUser] = useState<User | null>(null);
  /** false while creating a brand-new vault */
  const [hasVault, setHasVault] = useState(false);
  const slowTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const failedUnlocks = useRef(0);

  const show = useCallback((next: Screen) => {
    if (next !== 'boot') clearTimeout(slowTimer.current);
    setScreen(next);
  }, []);

  /** The loading screen says what's happening, and says so if it's taking unusually long. */
  const booting = useCallback((message: string) => {
    setScreen('boot');
    setBootSlow(false);
    setBootMessage(message);
    clearTimeout(slowTimer.current);
    slowTimer.current = setTimeout(() => {
      setBootSlow(true);
      setBootMessage('This is taking longer than usual. Check your connection.');
      notify('warning', 'Slow to connect', 'Firebase took more than 10 seconds to respond.');
    }, SLOW_MS);
  }, []);

  const denied = useCallback(() => {
    clearVaultCache();
    void signOut(auth);
    show('signin');
    setSignInError(DENIED_MESSAGE);
  }, [show]);

  useEffect(() => {
    booting('Starting up');
    getRedirectResult(auth).catch(error => {
      console.error('Google sign-in (redirect) failed:', error);
      setSignInError(signInFailure(error));
    });

    return onAuthStateChanged(auth, async signedIn => {
      if (!signedIn) {
        clearVaultCache();
        show('signin');
        return;
      }
      setUser(signedIn);
      const cached = readCachedVault(signedIn.uid);
      if (cached) {
        // Show the unlock screen straight away, then check Firestore for anything newer in the background.
        setRemote(cached);
        setHasVault(true);
        show('lock');
        getDoc(vaultRef())
          .then(async snap => {
            const fresh = toVaultDoc(snap.data(), KEY_ITERATIONS);
            const known = getRemote();
            if (fresh && known && fresh.version === known.version && fresh.iv === known.iv) return;
            const result = await applyRemoteUpdate(fresh);
            if (result === 'lock') lockNow();
            else if (result === 'updated') logActivity('Loaded newer changes from another device', 'restore');
            else if (!isUnlocked()) setHasVault(!!fresh);
          })
          .catch(error => {
            if (errorCode(error) === 'permission-denied') denied();
            else notify('warning', 'Using the copy saved in this tab',
              `Firestore couldn’t be reached, so newer changes from other devices may be missing. Saving needs a connection.\n${describe(error)}`);
          });
        return;
      }
      booting('Loading your vault');
      try {
        const snap = await getDoc(vaultRef());
        const doc = toVaultDoc(snap.data(), KEY_ITERATIONS);
        setRemote(doc);
        setHasVault(!!doc);
      } catch (error) {
        if (errorCode(error) === 'permission-denied') denied();
        else {
          show('signin');
          setSignInError('Could not reach the vault. Check your connection and try again.');
          notify('error', 'Couldn’t load the vault', describe(error));
        }
        return;
      }
      show('lock');
    });
  }, [booting, denied, show]);

  useEffect(() => () => clearTimeout(slowTimer.current), []);

  const signIn = useCallback(async () => {
    setSignInError('');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ login_hint: allowedEmail });
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = errorCode(error) ?? '';
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(code)) {
        try {
          await signInWithRedirect(auth, provider);
        } catch {
          setSignInError('Google sign-in is unavailable in this browser.');
        }
      } else if (code === 'auth/unauthorized-domain') {
        setSignInError('Add this local address to Firebase Authentication > Authorized domains, then try again.');
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        notify('error', 'Google sign-in failed', describe(error));
        console.error('Google sign-in failed:', error);
        setSignInError(code === 'auth/network-request-failed' ? 'Network error. Check your connection.' : signInFailure(error));
      }
    }
  }, []);

  /**
   * Unlocks the vault (or creates it). On failure resolves to the message to show and, after three wrong
   * passwords, how long to keep the button busy before the next try.
   */
  const unlock = useCallback(async (password: string, confirm: string): Promise<UnlockResult> => {
    if (!hasVault) {
      if (password.length < 8) return { error: 'Use at least 8 characters.' };
      if (password !== confirm) return { error: 'The passwords do not match.' };
      if (!(await createVault(password))) return { error: 'Could not create the vault. Check your connection.' };
      await loadActivity();
      logActivity('Created the vault', 'shield');
    } else {
      try {
        await unlockVault(password);
        await loadActivity();
        const wrong = failedUnlocks.current;
        logActivity(wrong ? `Unlocked after ${plural(wrong, 'wrong master password', 'wrong master passwords')}` : 'Unlocked', wrong ? 'alert' : 'unlock');
        failedUnlocks.current = 0;
      } catch {
        failedUnlocks.current++;
        if (failedUnlocks.current >= 3) {
          return { error: 'Wrong master password. Wait a few seconds before trying again.', waitMs: Math.min(failedUnlocks.current * 2000, 15000) };
        }
        return { error: 'Wrong master password.' };
      }
    }
    show('vault');
    return { error: '' };
  }, [hasVault, show]);

  return { screen, bootMessage, bootSlow, signInError, user, hasVault, signIn, unlock };
}
