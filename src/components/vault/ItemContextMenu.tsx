import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { copyToClipboard } from '../../lib/clipboard';
import type { ItemGroup } from '../../lib/filters';
import { digits, envLines, envValue, fieldValue, looksLikeEmail, recoveryCodes, sshCommand, summary, typeOf, usedRecoveryCodes } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Icon, type IconName } from '../common/Icon';

export interface MenuPosition {
  x: number;
  y: number;
}

interface MenuEntry {
  key: string;
  icon: IconName;
  label: string;
  hint?: string;
  danger?: boolean;
  /** keep the menu open after choosing (used for "click again" confirmation) */
  keepOpen?: boolean;
  run: () => void;
}

const EDGE = 8;

/** The right-click menu for a tile (desktop). Every choice acts on the tile's items. */
export function ItemContextMenu({ group, at, onClose }: { group: ItemGroup; at: MenuPosition; onClose: () => void }) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);
  const [confirming, setConfirming] = useState(false);
  const first = group.accts[0];
  const ids = new Set(group.accts.map(a => a.id));
  const several = group.accts.length > 1;
  // with several items under one name, copy from the first (the primary, when one is set)
  const which = several ? summary(first) : undefined;
  const inTrash = ui.view === 'trash';

  // keep the whole menu inside the window
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      x: Math.max(EDGE, Math.min(at.x, innerWidth - width - EDGE)),
      y: at.y + height > innerHeight - EDGE ? Math.max(EDGE, at.y - height) : at.y,
    });
    el.querySelector<HTMLButtonElement>('.ctx-item')?.focus();
  }, [at]);

  // close on a click elsewhere, scrolling, resizing or leaving the window
  useEffect(() => {
    const away = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const close = () => onClose();
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', close, true);
    addEventListener('resize', close);
    addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('scroll', close, true);
      removeEventListener('resize', close);
      removeEventListener('blur', close);
    };
  }, [onClose]);

  const entries: (MenuEntry | 'sep')[] = inTrash
    ? [
      { key: 'open', icon: 'chev', label: 'Open', run: () => ui.openSheet(group.k) },
      'sep',
      { key: 'restore', icon: 'restore', label: several ? `Restore ${group.accts.length} items` : 'Restore', run: () => void actions.restoreFromTrash(ids) },
      {
        key: 'forever', icon: 'trash', danger: true, keepOpen: !confirming,
        label: confirming ? 'Click again to delete for good' : 'Delete forever',
        run: () => (confirming ? void actions.deleteForever(ids) : setConfirming(true)),
      },
    ]
    : [
      { key: 'open', icon: 'chev', label: 'Open', run: () => ui.openSheet(group.k) },
      { key: 'edit', icon: 'edit', label: 'Edit', hint: which, run: () => ui.openDialog({ kind: 'item', editing: first }) },
      ...copyEntries(),
      'sep',
      { key: 'look', icon: 'image', label: 'Icon and color', run: () => ui.openDialog({ kind: 'look', groupKey: group.k }) },
      { key: 'folder', icon: 'folder', label: first.folder ? 'Move to another folder' : 'Move to folder', run: () => ui.openDialog({ kind: 'moveFolder', ids: [...ids] }) },
      {
        key: 'archive', icon: group.archived ? 'restore' : 'archive', label: group.archived ? 'Restore' : 'Archive',
        run: () => void actions.archiveItems(group.accts, !group.archived),
      },
      {
        key: 'select', icon: 'selectCircle', label: 'Select',
        run: () => {
          ui.setSelecting(true);
          ui.setPicked(new Set(ids));
        },
      },
      'sep',
      { key: 'trash', icon: 'trash', label: 'Move to Trash', danger: true, run: () => void actions.moveToTrash(ids) },
    ];

  function copyEntries(): MenuEntry[] {
    const list: MenuEntry[] = [];
    const type = typeOf(first);
    if (type === 'login' && first.user) {
      const what = looksLikeEmail(first.user) ? 'Email' : 'Username';
      list.push({ key: 'cuser', icon: 'user', label: `Copy ${what.toLowerCase()}`, hint: which, run: () => void copyToClipboard(what, first.user!) });
    }
    if (type === 'login' && first.pass) list.push({ key: 'cpass', icon: 'key', label: 'Copy password', hint: which, run: () => void copyToClipboard('Password', first.pass!, { secret: true }) });
    if (type === 'card' && fieldValue(first, 'number')) {
      list.push({ key: 'ccard', icon: 'card', label: 'Copy card number', hint: which, run: () => void copyToClipboard('Card number', digits(fieldValue(first, 'number')), { secret: true }) });
    }
    if (type === 'bank' && fieldValue(first, 'account')) {
      list.push({ key: 'cacct', icon: 'bank', label: 'Copy account number', hint: which, run: () => void copyToClipboard('Account number', digits(fieldValue(first, 'account')), { secret: true }) });
    }
    if (type === 'id' && fieldValue(first, 'number')) {
      list.push({ key: 'cdoc', icon: 'idcard', label: 'Copy document number', hint: which, run: () => void copyToClipboard('Document number', fieldValue(first, 'number'), { secret: true }) });
    }
    if (type === 'server') {
      const command = sshCommand(first);
      if (command) list.push({ key: 'cssh', icon: 'terminalCopy', label: 'Copy SSH command', hint: which, run: () => void copyToClipboard('SSH command', command) });
      if (fieldValue(first, 'user')) list.push({ key: 'csuser', icon: 'user', label: 'Copy username', hint: which, run: () => void copyToClipboard('Username', fieldValue(first, 'user')) });
      if (fieldValue(first, 'pass')) list.push({ key: 'cspass', icon: 'key', label: 'Copy password', hint: which, run: () => void copyToClipboard('Password', fieldValue(first, 'pass'), { secret: true }) });
    }
    if (type === 'api') {
      if (fieldValue(first, 'key')) list.push({ key: 'capi', icon: 'key', label: 'Copy API key', hint: which, run: () => void copyToClipboard('API key', fieldValue(first, 'key'), { secret: true }) });
      const lines = envLines(first);
      if (lines.length) {
        list.push({ key: 'cenv', icon: 'api', label: 'Copy as .env', hint: which,
          run: () => void copyToClipboard('.env lines', `${lines.map(l => `${l.name}=${envValue(l.value)}`).join('\n')}\n`, { secret: true }) });
      }
    }
    if (type === 'member') {
      if (fieldValue(first, 'number')) list.push({ key: 'cmem', icon: 'member', label: 'Copy member number', hint: which, run: () => void copyToClipboard('Member number', fieldValue(first, 'number')) });
      if (fieldValue(first, 'phone')) list.push({ key: 'cphone', icon: 'phone', label: 'Copy provider phone', hint: which, run: () => void copyToClipboard('Provider phone', fieldValue(first, 'phone')) });
    }
    // recovery phrases are never offered for copying here
    if (type === 'codes') {
      const used = usedRecoveryCodes(first);
      const next = recoveryCodes(first).find(c => !used.has(c));
      if (next) list.push({ key: 'ccode', icon: 'codes', label: 'Copy next unused code', hint: which, run: () => void copyToClipboard('Recovery code', next, { secret: true }) });
    }
    return list;
  }

  const choose = (entry: MenuEntry) => {
    if (!entry.keepOpen) onClose();
    entry.run();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.ctx-item') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const move = (i: number) => items[(i + items.length) % items.length]?.focus();
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation(); // Esc closes the menu; it doesn't lock the vault
      onClose();
      document.querySelector<HTMLElement>(`.tile[data-k="${CSS.escape(group.k)}"]`)?.focus();
    } else if (e.key === 'ArrowDown') { e.preventDefault(); move(at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(at - 1); }
    else if (e.key === 'Home') { e.preventDefault(); move(0); }
    else if (e.key === 'End') { e.preventDefault(); move(items.length - 1); }
  };

  return (
    <div ref={ref} className="ctxmenu" role="menu" aria-label={`${group.name} options`} style={{ left: pos.x, top: pos.y }} onKeyDown={onKeyDown}
      onContextMenu={e => e.preventDefault()}>
      <div className="ctx-head" aria-hidden="true">{group.name}</div>
      {entries.map((entry, i) => entry === 'sep'
        ? <div key={`sep-${i}`} className="ctx-sep" role="separator" />
        : (
          <button key={entry.key} type="button" role="menuitem" className={entry.danger ? 'ctx-item danger' : 'ctx-item'} onClick={() => choose(entry)}>
            <Icon name={entry.icon} />
            <span className="ctx-t">{entry.label}</span>
            {entry.hint && <span className="ctx-hint">{entry.hint}</span>}
          </button>
        ))}
    </div>
  );
}
