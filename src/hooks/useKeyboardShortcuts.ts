import { useEffect, useRef, type RefObject } from 'react';
import { useVaultUI } from '../state/vaultUI';
import { toast } from '../lib/toast';
import { lockNow, signOutNow } from './useSession';

const DOUBLE_ESC_MS = 600;
const anyDialogOpen = () => !!document.querySelector('dialog[open]');

/**
 * `/` jumps to search. Esc first closes the filter panel or leaves select mode; otherwise Esc locks the vault and
 * Esc twice (within 0.6s) signs out.
 */
export function useKeyboardShortcuts(searchRef: RefObject<HTMLInputElement | null>) {
  const ui = useVaultUI();
  const latest = useRef(ui);
  latest.current = ui;

  useEffect(() => {
    let escTimer: ReturnType<typeof setTimeout> | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (anyDialogOpen()) return;
      const { filterOpen, setFilterOpen, selecting, setSelecting } = latest.current;
      if (e.key === 'Escape') {
        if (e.repeat) return;
        e.preventDefault();
        if (filterOpen) {
          setFilterOpen(false);
          document.getElementById('filterBtn')?.focus();
          return;
        }
        if (selecting) {
          setSelecting(false);
          return;
        }
        if (escTimer !== null) {
          clearTimeout(escTimer);
          escTimer = null;
          signOutNow().catch(() => toast('Sign out failed. Try again.'));
        } else {
          toast('Locking. Press Esc again to sign out');
          escTimer = setTimeout(() => {
            escTimer = null;
            if (!anyDialogOpen()) lockNow();
          }, DOUBLE_ESC_MS);
        }
        return;
      }
      const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (escTimer) clearTimeout(escTimer);
    };
  }, [searchRef]);
}
