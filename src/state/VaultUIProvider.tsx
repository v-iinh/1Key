import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useStore } from '../lib/createStore';
import { buildFlagTests, EMPTY_FILTERS, folderNames, folderOf, toggled, visibleGroups, type FilterState, type View, type ViewContext } from '../lib/filters';
import { vaultStore } from '../lib/vault/vaultStore';
import { VaultUIContext, type DialogState, type Layout, type OpenAccount, type VaultUI } from './vaultUI';

const SHEET_CLOSE_MS = 200;
const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

export function VaultUIProvider({ children }: { children: ReactNode }) {
  const all = useStore(vaultStore);
  const entries = useMemo(() => all.filter(e => !e.deletedAt), [all]);
  const trash = useMemo(() => all.filter(e => e.deletedAt), [all]);
  const [view, setViewState] = useState<View>('all');
  const [layout, setLayout] = useLocalStorage<Layout>('1key.layout', 'grid', v => (v === 'list' ? 'list' : 'grid'));
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selecting, setSelectingState] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [sheetClosing, setSheetClosing] = useState(false);
  const [openAccount, setOpenAccount] = useState<OpenAccount>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keyboardInput = useRef(false);

  useEffect(() => {
    const onKeyDown = () => { keyboardInput.current = true; };
    const onPointerDown = () => { keyboardInput.current = false; };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      clearTimeout(closeTimer.current);
    };
  }, []);

  const closeSheet = useCallback((instant = false) => {
    clearTimeout(closeTimer.current);
    const key = openKey;
    const done = () => {
      setSheetClosing(false);
      setOpenKey(null);
      // return focus to the tile that opened the sheet
      if (key && keyboardInput.current) {
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`.tile[data-k="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }));
      }
    };
    if (!key) return;
    if (instant || prefersReducedMotion()) done();
    else {
      setSheetClosing(true);
      closeTimer.current = setTimeout(done, SHEET_CLOSE_MS);
    }
  }, [openKey]);

  const openKeyRef = useRef<string | null>(null);
  openKeyRef.current = openKey;
  const openSheet = useCallback((key: string) => {
    clearTimeout(closeTimer.current);
    setSheetClosing(false);
    if (key !== openKeyRef.current) setOpenAccount(null);
    setOpenKey(key);
  }, []);

  const setSelecting = useCallback((on: boolean) => {
    setSelectingState(on);
    setPicked(new Set());
    if (on) {
      clearTimeout(closeTimer.current);
      setSheetClosing(false);
      setOpenKey(null);
    }
  }, []);

  const setView = useCallback((next: View) => {
    if (!folderOf(next)) setFilters(f => (f.flags.has('archived') ? { ...f, flags: toggled(f.flags, 'archived', false) } : f));
    setViewState(next);
    clearTimeout(closeTimer.current);
    setSheetClosing(false);
    setOpenKey(null);
    setPicked(new Set());
    setFilterOpen(false);
    window.scrollTo({ top: 0 });
    document.querySelector('.scroll')?.scrollTo({ top: 0 });
  }, []);

  const clearFilters = useCallback(() => setFilters(EMPTY_FILTERS), []);
  const openDialog = useCallback((next: DialogState) => setDialog(next), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  const tests = useMemo(() => buildFlagTests(view === 'trash' ? trash : entries), [view, trash, entries]);
  const context = useMemo<ViewContext>(() => ({ entries: all, view, filters, query, tests }), [all, view, filters, query, tests]);
  const groups = useMemo(() => visibleGroups(context), [context]);
  const folders = useMemo(() => folderNames(entries), [entries]);

  // A folder page whose folder no longer exists (renamed, merged, emptied) falls back to All items.
  const folder = folderOf(view);
  useEffect(() => {
    if (folder && !folders.includes(folder)) setView('all');
  }, [folder, folders, setView]);

  // Selected ids that are no longer visible drop out of the selection.
  useEffect(() => {
    if (!selecting) return;
    const visible = new Set(groups.flatMap(g => g.accts.map(a => a.id)));
    setPicked(current => ([...current].every(id => visible.has(id)) ? current : new Set([...current].filter(id => visible.has(id)))));
  }, [groups, selecting]);

  const ui: VaultUI = {
    entries, trash, all, view, setView, layout, setLayout, query, setQuery, filters, setFilters, clearFilters, filterOpen, setFilterOpen,
    context, groups, folders, selecting, setSelecting, picked, setPicked,
    openKey, openSheet, closeSheet, sheetClosing, openAccount, setOpenAccount,
    dialog, openDialog, closeDialog,
  };
  return <VaultUIContext.Provider value={ui}>{children}</VaultUIContext.Provider>;
}
