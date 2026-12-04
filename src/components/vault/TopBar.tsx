import type { RefObject } from 'react';
import { useConsoleBadge } from '../../hooks/useNoticeBadge';
import { useVaultUI } from '../../state/vaultUI';
import { Brand } from '../common/Brand';
import { Icon } from '../common/Icon';
import { LayoutToggle } from './LayoutToggle';

/** The bar above the items: search (and, on phones, the logo and tool buttons). */
export function TopBar({ searchRef }: { searchRef: RefObject<HTMLInputElement | null> }) {
  const ui = useVaultUI();
  const badge = useConsoleBadge();
  return (
    <header className="top">
      <Brand />
      <div className="top-acts">
        <button className="icon" type="button" id="consoleBtnM" aria-label={badge.count ? `Console, ${badge.count} new` : 'Console'} onClick={() => ui.openDialog({ kind: 'console' })}>
          <Icon name="terminal" w={1.8} />
          <span className={badge.count ? 'dot' : 'dot hidden'} id="consoleDot" style={{ background: badge.urgent ? undefined : '#4b8bfb' }} />
        </button>
        <button className="icon" type="button" id="dbBtnM" aria-label="Database" onClick={() => ui.openDialog({ kind: 'database' })}>
          <Icon name="database" w={1.8} />
        </button>
        <button className="icon" type="button" id="settingsBtnM" aria-label="Settings" onClick={() => ui.openDialog({ kind: 'settings' })}>
          <Icon name="gear" w={1.8} />
        </button>
      </div>
      <LayoutToggle />
      <div className="search">
        <Icon name="search" w={2} join={false} />
        <input
          id="q"
          ref={searchRef}
          type="search"
          placeholder="Search 1Key"
          aria-label="Search accounts"
          autoComplete="off"
          enterKeyHint="search"
          value={ui.query}
          onChange={e => ui.setQuery(e.target.value)}
        />
        <kbd aria-hidden="true">/</kbd>
      </div>
    </header>
  );
}
