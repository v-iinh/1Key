import { Logo } from '../common/Brand';

interface BootScreenProps {
  message: string;
  slow: boolean;
}

/** The loading screen, with a status line that changes if Firebase is slow. */
export function BootScreen({ message, slow }: BootScreenProps) {
  return (
    <div id="boot" className={slow ? 'boot slow' : 'boot'} role="status" aria-live="polite">
      <div className="boot-in">
        <div className="boot-mark"><Logo className="" /></div>
        <div className="boot-name">1Key</div>
        <div className="boot-bar" aria-hidden="true"><span /></div>
        <p className="boot-msg" id="bootMsg">{message}</p>
      </div>
    </div>
  );
}
