import { useEffect, useRef } from 'react';
import { useBodyClass } from '../../hooks/useBodyClass';
import { useIdleLock } from '../../hooks/useIdleLock';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useVaultUI } from '../../state/vaultUI';
import { DetailsSheet } from '../details/DetailsSheet';
import { DialogHost } from '../dialogs/DialogHost';
import { ActiveFilters } from './ActiveFilters';
import { BulkBar } from './BulkBar';
import { ItemGrid } from './ItemGrid';
import { Sidebar } from './Sidebar';
import { TabBar } from './TabBar';
import { TopBar } from './TopBar';
import { TypeChips } from './TypeChips';
import { ViewHeader } from './ViewHeader';

const DESKTOP = '(min-width:861px)';

/** The unlocked vault: sidebar, items, details sheet and dialogs. */
export function VaultScreen() {
  const ui = useVaultUI();
  const searchRef = useRef<HTMLInputElement>(null);
  useKeyboardShortcuts(searchRef);
  useIdleLock();
  useBodyClass('selecting', ui.selecting);
  // While Notifications or Database is open, its sidebar row carries the yellow marker instead of the current page.
  const tool = ui.dialog?.kind;
  useBodyClass('tool-open', tool === 'notifications' || tool === 'database' || tool === 'settings' || tool === 'changePassword');

  useEffect(() => {
    if (matchMedia(DESKTOP).matches) searchRef.current?.focus();
  }, []);

  // A tap outside the filter panel closes it.
  const { filterOpen, setFilterOpen } = ui;
  useEffect(() => {
    if (!filterOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('#filterPop,#filterBtn,#fpScrim')) setFilterOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [filterOpen, setFilterOpen]);

  return (
    <>
      <section id="vault" className="app">
        <Sidebar />
        <div className="main">
          <TopBar searchRef={searchRef} />
          <div className="scroll">
            <div className="inner">
              <ViewHeader />
              <ActiveFilters />
              <TypeChips />
              <ItemGrid />
            </div>
          </div>
        </div>
        <TabBar />
        <div className={ui.filterOpen ? 'fp-scrim' : 'fp-scrim hidden'} id="fpScrim" onClick={() => setFilterOpen(false)} />
        <BulkBar />
      </section>
      {ui.openKey && <DetailsSheet />}
      <DialogHost />
    </>
  );
}
