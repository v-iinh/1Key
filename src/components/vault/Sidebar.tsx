import type { ReactNode } from 'react';
import { useNoticeBadge } from '../../hooks/useNoticeBadge';
import { lockNow, signOutNow } from '../../hooks/useSession';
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

export function Sidebar({ email }: { email: string }) {
  const ui = useVaultUI();
  const { unread, hasProblems } = useNoticeBadge();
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
        <button className={tool === 'notifications' ? 'nav active' : 'nav'} type="button" id="notifBtn" onClick={() => ui.openDialog({ kind: 'notifications' })}>
          <Icon name="bell" w={NAV_STROKE} />Notifications
          <span className={['badge', !unread && 'hidden', !hasProblems && 'info'].filter(Boolean).join(' ')} id="notifCount">
            {unread > 99 ? '99+' : String(unread)}
          </span>
        </button>
        <button className={tool === 'database' ? 'nav active' : 'nav'} type="button" id="dbBtn" onClick={() => ui.openDialog({ kind: 'database' })}>
          <Icon name="database" w={NAV_STROKE} />Database
        </button>
      </div>

      <div className="navgroup side-foot">
        <div className="nav-h">Account</div>
        <div className="who">
          <span className="avatar" id="avatar" aria-hidden="true">{(email[0] ?? '?').toUpperCase()}</span>
          <span id="who">{email}</span>
        </div>
        <button className="nav" type="button" id="lockNow" onClick={lockNow}>
          <Icon name="lock" w={NAV_STROKE} />Lock vault
          <span className="keys" aria-label="Shortcut: Escape"><kbd>Esc</kbd></span>
        </button>
        <button className="nav" type="button" id="signOut2" onClick={() => void signOutNow()}>
          <Icon name="signOut" w={NAV_STROKE} />Sign out
          <span className="keys" aria-label="Shortcut: Escape twice"><kbd>Esc</kbd><kbd>Esc</kbd></span>
        </button>
      </div>
    </aside>
  );
}
