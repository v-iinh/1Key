import { useEffect, useRef, type RefObject } from 'react';
import { useVaultUI } from '../state/vaultUI';
import { lockNow } from './useSession';

/** Shortcuts pause while a dialog or a right-click menu is open. */
const anyDialogOpen = () => !!document.querySelector('dialog[open], .ctxmenu');

/**
 * `/` jumps to search. Esc first closes the filter panel or leaves select mode; otherwise it locks the vault.
 */
export function useKeyboardShortcuts(searchRef: RefObject<HTMLInputElement | null>) {
  const ui = useVaultUI();
  const latest = useRef(ui);
  latest.current = ui;

  useEffect(() => {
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
        lockNow();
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
    };
  }, [searchRef]);
}
