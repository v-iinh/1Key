import { createContext, useContext } from 'react';
import type { FilterState, ItemGroup, View, ViewContext } from '../lib/filters';
import type { ConsoleTab } from '../components/dialogs/ConsoleDialog';
import type { ItemType, VaultItem } from '../lib/items';

export type Layout = 'grid' | 'list';

/** Which dialog is open (the details sheet is separate, since dialogs can open on top of it). */
export type DialogState =
  | { kind: 'item'; editing?: VaultItem; subject?: string; type?: ItemType }
  | { kind: 'look'; groupKey: string }
  | { kind: 'itemSettings'; itemId: string }
  | { kind: 'moveFolder'; ids: string[] }
  | { kind: 'folderSettings' }
  | { kind: 'renameFolder' }
  | { kind: 'mergeFolders' }
  | { kind: 'folders' }
  | { kind: 'console'; tab?: ConsoleTab }
  | { kind: 'database' }
  | { kind: 'settings' }
  | { kind: 'changePassword' };

/** In an accordion: the open item's id, `false` when the user closed them all, `null` for "use the default". */
export type OpenAccount = string | false | null;

export interface VaultUI {
  /** every item outside the Trash */
  entries: VaultItem[];
  /** items in the Trash */
  trash: VaultItem[];
  /** everything, Trash included (for looks shared by a name) */
  all: VaultItem[];
  view: View;
  setView: (view: View) => void;
  layout: Layout;
  setLayout: (layout: Layout) => void;
  query: string;
  setQuery: (query: string) => void;
  filters: FilterState;
  setFilters: (update: FilterState | ((current: FilterState) => FilterState)) => void;
  clearFilters: () => void;
  filterOpen: boolean;
  setFilterOpen: (open: boolean) => void;

  /** everything filter and grouping logic needs, for the current page */
  context: ViewContext;
  groups: ItemGroup[];
  folders: string[];

  selecting: boolean;
  setSelecting: (on: boolean) => void;
  picked: ReadonlySet<string>;
  setPicked: (update: ReadonlySet<string> | ((current: ReadonlySet<string>) => ReadonlySet<string>)) => void;

  openKey: string | null;
  openSheet: (groupKey: string) => void;
  closeSheet: (instant?: boolean) => void;
  sheetClosing: boolean;
  openAccount: OpenAccount;
  setOpenAccount: (value: OpenAccount) => void;

  dialog: DialogState | null;
  openDialog: (dialog: DialogState) => void;
  closeDialog: () => void;
}

export const VaultUIContext = createContext<VaultUI | null>(null);

export function useVaultUI(): VaultUI {
  const ui = useContext(VaultUIContext);
  if (!ui) throw new Error('useVaultUI must be used inside <VaultUIProvider>');
  return ui;
}
