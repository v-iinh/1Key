import { useEffect, useRef } from 'react';
import { useBodyClass } from '../../hooks/useBodyClass';
import { useIdleLock } from '../../hooks/useIdleLock';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useVaultActions } from '../../hooks/useVaultActions';
import { folderOf } from '../../lib/filters';
import { TRASH_DAYS } from '../../lib/items';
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
  useBodyClass('tool-open', tool === 'console' || tool === 'database' || tool === 'settings' || tool === 'changePassword');

  // Items in the Trash for a week are deleted for good: checked on unlock, then every hour.
  const { purgeTrash } = useVaultActions();
  useEffect(() => {
    void purgeTrash();
    const timer = setInterval(() => void purgeTrash(), 60 * 60 * 1000);
    return () => clearInterval(timer);
  }, [purgeTrash]);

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
      <section id="vault" className="app" onContextMenu={e => {
        // Desktop right-click on empty space: a folder's page opens that folder's settings, anywhere else opens
        // Settings. Tiles have their own menu; text fields keep the browser's menu for copy and paste.
        if (!matchMedia(DESKTOP).matches) return;
        const target = e.target as Element;
        if (target.closest('.tile, .ctxmenu, .filterpop, input, textarea, select, [contenteditable]')) return;
        e.preventDefault();
        ui.openDialog(folderOf(ui.view) && target.closest('.scroll') ? { kind: 'folderSettings' } : { kind: 'settings' });
      }}>
        <Sidebar />
        <div className="main">
          <TopBar searchRef={searchRef} />
          <div className="scroll">
            <div className="inner">
              <ViewHeader />
              {ui.view === 'trash' && ui.trash.length > 0 && (
                <p className="viewnote" id="trashNote">Deleted items stay here for {TRASH_DAYS} days, then they’re removed for good. Open one to restore it.</p>
              )}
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
