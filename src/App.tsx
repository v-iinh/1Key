import { Toast } from './components/common/Toast';
import { BootScreen } from './components/screens/BootScreen';
import { LockScreen } from './components/screens/LockScreen';
import { SignInScreen } from './components/screens/SignInScreen';
import { VaultScreen } from './components/vault/VaultScreen';
import { signOutNow, useSession } from './hooks/useSession';
import { VaultUIProvider } from './state/VaultUIProvider';

/** Shows the screen for where you are: loading, sign-in, unlock, or the vault. */
export function App() {
  const session = useSession();
  return (
    <>
      {session.screen === 'boot' && <BootScreen message={session.bootMessage} slow={session.bootSlow} />}
      {session.screen === 'signin' && <SignInScreen error={session.signInError} onSignIn={() => void session.signIn()} />}
      {session.screen === 'lock' && (
        <LockScreen user={session.user} hasVault={session.hasVault} onUnlock={session.unlock} onSignOut={() => void signOutNow()} />
      )}
      {session.screen === 'vault' && (
        <VaultUIProvider>
          <VaultScreen email={session.user?.email ?? ''} />
        </VaultUIProvider>
      )}
      <Toast />
    </>
  );
}
