import { useEffect } from 'react';
import { IDLE_LOCK_MS } from '../config';
import { lockNow } from './useSession';

/** Locks the vault after a while without clicks, key presses or touches. */
export function useIdleLock() {
  useEffect(() => {
    let timer = setTimeout(lockNow, IDLE_LOCK_MS);
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lockNow, IDLE_LOCK_MS);
    };
    const events = ['click', 'keydown', 'touchstart'] as const;
    events.forEach(name => document.addEventListener(name, reset, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach(name => document.removeEventListener(name, reset));
    };
  }, []);
}
