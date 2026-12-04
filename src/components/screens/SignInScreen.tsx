import { Brand, GoogleIcon } from '../common/Brand';
import { Icon } from '../common/Icon';
import { FeatureList, GateHero, type Feature } from './GateHero';

const FEATURES: Feature[] = [
  { icon: 'shield', title: 'Encrypted on your device', text: 'AES-256 with a key only your master password can make. Firebase only ever stores ciphertext.' },
  { icon: 'devices', title: 'Everywhere you sign in', text: 'The same vault on your phone, tablet and computer, with nothing to install.' },
  { icon: 'upload', title: 'Bring your passwords', text: 'Import from Chrome, Bitwarden, 1Password and other managers in one step.' },
];

interface SignInScreenProps {
  error: string;
  onSignIn: () => void;
}

export function SignInScreen({ error, onSignIn }: SignInScreenProps) {
  return (
    <section id="signin" className="gate split">
      <GateHero title="The password manager that never sees your passwords." text="Logins, cards, bank details and notes, encrypted before they leave this device.">
        <FeatureList features={FEATURES} />
      </GateHero>
      <div className="gate-main">
        <div className="gatecard">
          <Brand narrowOnly />
          <h1>Sign in</h1>
          <p className="sub">Continue with Google to open your vault. You’ll unlock it with your master password next.</p>
          <button className="btn full google" id="googleBtn" type="button" onClick={onSignIn}>
            <GoogleIcon />
            Continue with Google
          </button>
          <p className="err" id="siErr" role="alert">{error}</p>
          <div className="gatefoot">
            <Icon name="shield" />
            <span>Your master password never leaves this device and can’t be recovered by anyone, including us.</span>
          </div>
        </div>
        <p className="legal">© <span id="year">{new Date().getFullYear()}</span> 1Key. End-to-end encrypted with AES-256-GCM.</p>
      </div>
    </section>
  );
}
