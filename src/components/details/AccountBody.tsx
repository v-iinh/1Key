import { useVaultActions } from '../../hooks/useVaultActions';
import { fieldValue, filledCustomFields, formatDate, TYPES, typeOf, type VaultItem } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Button, IconButton } from '../common/Buttons';
import { CardFace } from './CardFace';
import { Field } from './Field';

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
        <Field key={f.id} label={f.label || 'Field'} value={f.value} secret={f.hidden} plain={!f.hidden} />
      ))}
      {type === 'note'
        ? <Field label="Note" value={item.notes} notes secret />
        : item.notes && <Field label="Notes" value={item.notes} notes copyable />}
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
    </>
  );
}
