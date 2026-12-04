import { useConfirmTap } from '../../hooks/useConfirmTap';
import { useVaultActions } from '../../hooks/useVaultActions';
import { endOfMonth, EXPIRING_SOON_DAYS, fieldValue, filledCustomFields, formatDate, isExpiryField, TYPES, typeOf, type VaultItem } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Button, IconButton } from '../common/Buttons';
import { CardFace } from './CardFace';
import { Field } from './Field';

/** "08/29 · Expired", "08/29 · Expires soon" or just "08/29" */
function withExpiryStatus(value: string): string {
  const end = endOfMonth(value)?.getTime();
  if (end == null) return value;
  if (end < Date.now()) return `${value} · Expired`;
  return end - Date.now() < EXPIRING_SOON_DAYS * 864e5 ? `${value} · Expires soon` : value;
}

interface AccountBodyProps {
  item: VaultItem;
  /** every item under the same name, when there's more than one (enables "primary") */
  peers?: VaultItem[];
}

/** One item's details and its actions (primary, Edit, Settings). */
export function AccountBody({ item, peers }: AccountBodyProps) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const type = typeOf(item);
  const filled = TYPES[type].fields.filter(f => fieldValue(item, f.k));
  const forever = useConfirmTap();
  const inTrash = !!item.deletedAt;

  return (
    <>
      {type === 'login' && (
        <>
          <Field label="Username" value={item.user} />
          <Field label="Password" value={item.pass} secret />
        </>
      )}
      {type === 'card' && fieldValue(item, 'number') && <CardFace item={item} />}
      {type !== 'login' && filled.length > 0 && (
        <div className="fgrid">
          {filled.map(f => (
            <Field
              key={f.k}
              className={f.pair ? 'half' : undefined}
              label={f.label}
              value={fieldValue(item, f.k)}
              secret={f.secret}
              mask={f.mask}
              copy={f.copy}
              notes={f.multi}
              plain={!f.mono}
              format={f.input === 'date' ? formatDate : undefined}
            />
          ))}
        </div>
      )}
      {filledCustomFields(item).map(f => (
        <Field key={f.id} label={f.label || 'Field'} value={f.value} secret={f.hidden} plain={!f.hidden && !isExpiryField(f)}
          format={isExpiryField(f) ? withExpiryStatus : undefined} />
      ))}
      {type === 'note'
        ? <Field label="Note" value={item.notes} notes secret />
        : item.notes && <Field label="Notes" value={item.notes} notes copyable />}
      {inTrash ? (
        <div className="actions">
          <Button variant="ghost sm" icon="restore" onClick={() => void actions.restoreFromTrash(new Set([item.id]))}>Restore</Button>
          <Button variant={forever.armed ? 'danger sm' : 'ghost danger-ghost sm'} className={forever.armed ? 'sure' : undefined} icon="trash"
            onClick={() => forever.confirm(() => actions.deleteForever(new Set([item.id])))}>
            {forever.armed ? 'Tap again to delete for good' : 'Delete forever'}
          </Button>
        </div>
      ) : (
      <div className="actions">
        {peers && peers.length > 1 && (
          <IconButton
            icon="bookmark"
            label={item.primary ? 'Clear primary' : 'Set as primary'}
            extraClass={item.primary ? 'bookmark is-primary' : 'bookmark'}
            aria-pressed={!!item.primary}
            onClick={() => void actions.setPrimary(item, peers)}
          />
        )}
        <Button variant="ghost sm" icon="edit" onClick={() => ui.openDialog({ kind: 'item', editing: item })}>Edit</Button>
        <Button variant="ghost sm" icon="gear" onClick={() => ui.openDialog({ kind: 'itemSettings', itemId: item.id })}>Settings</Button>
      </div>
      )}
    </>
  );
}
