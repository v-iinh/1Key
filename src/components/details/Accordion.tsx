import { summary, type VaultItem } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Icon } from '../common/Icon';
import { AccountBody } from './AccountBody';

/** Several items under one name: one row each, one open at a time (the primary opens first). */
export function Accordion({ items }: { items: VaultItem[] }) {
  const { openAccount, setOpenAccount } = useVaultUI();
  const openId = openAccount === false ? null
    : items.some(a => a.id === openAccount) ? openAccount : items.find(a => a.primary)?.id ?? null;

  return (
    <div className="accs">
      {items.map(item => {
        const open = item.id === openId;
        const label = summary(item);
        const headerId = `acc-h-${item.id}`;
        const bodyId = `acc-b-${item.id}`;
        return (
          <section key={item.id} className={open ? 'acc on' : 'acc'}>
            <button className="acc-h" type="button" id={headerId} aria-controls={bodyId} aria-expanded={open}
              onClick={() => setOpenAccount(open ? false : item.id)}>
              <span className="acc-av" aria-hidden="true">{label.replace(/[^\p{L}\p{N}]/gu, '')[0]?.toUpperCase() || '?'}</span>
              <span className="acc-t"><span className="acc-u">{label}</span></span>
              {item.archived && <span className="tag">Archived</span>}
              <span className="acc-chev"><Icon name="chev" /></span>
            </button>
            <div className="acc-b" id={bodyId} role="region" aria-labelledby={headerId} inert={!open}>
              <div className="acc-in"><div className="acc-pad"><AccountBody item={item} peers={items} /></div></div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
