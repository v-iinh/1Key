import { useEffect } from 'react';
import { useStore } from '../lib/createStore';
import { autoLockStore } from '../lib/preferences';
import { lockNow } from './useSession';

/** Locks the vault after the chosen time (Settings > Auto-lock) without clicks, key presses or touches. */
export function useIdleLock() {
  const minutes = useStore(autoLockStore);
  useEffect(() => {
    const ms = minutes * 60 * 1000;
    let timer = setTimeout(lockNow, ms);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lockNow, ms);
    };
    const events = ['click', 'keydown', 'touchstart'] as const;
    events.forEach(name => document.addEventListener(name, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach(name => document.removeEventListener(name, reset));
    };
  }, [minutes]);
}
