import type { ReactNode } from 'react';
import { useConsoleBadge } from '../../hooks/useNoticeBadge';
import { lockNow } from '../../hooks/useSession';
import type { View } from '../../lib/filters';
import { plural } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Brand } from '../common/Brand';
import { Icon, type IconName } from '../common/Icon';

/** Sidebar icons use a lighter 1.8 stroke. */
const NAV_STROKE = 1.8;

function NavButton({ view, icon, children, title }: { view: View; icon: IconName; children: ReactNode; title?: string }) {
  const ui = useVaultUI();
  return (
    <button className="nav" type="button" data-view={view} aria-current={ui.view === view ? 'page' : undefined} title={title} onClick={() => ui.setView(view)}>
      <Icon name={icon} w={view.startsWith('folder:') ? undefined : NAV_STROKE} />
      {children}
    </button>
  );
}

export function Sidebar() {
  const ui = useVaultUI();
  const badge = useConsoleBadge();
  const active = ui.entries.filter(e => !e.archived).length;
  const archived = ui.entries.length - active;
  const tool = ui.dialog?.kind;

  return (
    <aside className="side" aria-label="Sidebar">
      <Brand />
      <button className="btn add" id="addBtn" type="button" onClick={() => ui.openDialog({ kind: 'item' })}>
        <Icon name="plus" />Add item
      </button>

      <nav className="navgroup" aria-label="Vault">
        <div className="nav-h">Vault</div>
        <NavButton view="all" icon="grid">All items<span className="n" id="nAll">{active || ''}</span></NavButton>
        <NavButton view="archived" icon="archive">Archived<span className="n" id="nArch">{archived || ''}</span></NavButton>
        <NavButton view="trash" icon="trash">Trash<span className="n" id="nTrash">{ui.trash.length || ''}</span></NavButton>
      </nav>

      <nav className={ui.folders.length ? 'navgroup' : 'navgroup hidden'} id="folderNav" aria-label="Folders">
        <div className="nav-h">Folders</div>
        <div className="folderlist" id="folderList">
          {ui.folders.map(folder => {
            const inFolder = ui.entries.filter(e => e.folder === folder);
            const count = inFolder.filter(e => !e.archived).length;
            const archivedCount = inFolder.length - count;
            return (
              <NavButton key={folder} view={`folder:${folder}`} icon="folder" title={`${folder}: ${plural(count, 'item', 'items')}${archivedCount ? `, ${archivedCount} archived` : ''}`}>
                <span className="nav-t">{folder}</span>
                <span className="n">{count ? String(count) : archivedCount ? '0' : ''}</span>
              </NavButton>
            );
          })}
        </div>
      </nav>

      <div className="navgroup">
        <div className="nav-h">Tools</div>
        <button className={tool === 'console' ? 'nav active' : 'nav'} type="button" id="consoleBtn" onClick={() => ui.openDialog({ kind: 'console' })}>
          <Icon name="terminal" w={NAV_STROKE} />Console
          <span className={['badge', !badge.count && 'hidden', !badge.urgent && 'info'].filter(Boolean).join(' ')} id="consoleCount">
            {badge.count > 99 ? '99+' : String(badge.count)}
          </span>
        </button>
        <button className={tool === 'database' ? 'nav active' : 'nav'} type="button" id="dbBtn" onClick={() => ui.openDialog({ kind: 'database' })}>
          <Icon name="database" w={NAV_STROKE} />Database
        </button>
      </div>

      <div className="navgroup side-foot">
        <div className="nav-h">Account</div>
        <button className={tool === 'settings' || tool === 'changePassword' ? 'nav active' : 'nav'} type="button" id="settingsBtn" onClick={() => ui.openDialog({ kind: 'settings' })}>
          <Icon name="gear" w={NAV_STROKE} />Settings
        </button>
        <button className="nav" type="button" id="lockNow" onClick={lockNow}>
          <Icon name="lock" w={NAV_STROKE} />Lock vault
          <span className="keys" aria-label="Shortcut: Escape"><kbd>Esc</kbd></span>
        </button>
      </div>
    </aside>
  );
}
