import { useConfirmTap } from '../../hooks/useConfirmTap';
import { useVaultActions } from '../../hooks/useVaultActions';
import { fieldValue, filledCustomFields, formatDate, looksLikeEmail, TYPES, typeOf, type FieldDef, type VaultItem } from '../../lib/items';
import { useVaultUI } from '../../state/vaultUI';
import { Button, IconButton } from '../common/Buttons';
import { CardFace } from './CardFace';
import { CustomFieldView } from './CustomFieldView';
import { Field } from './Field';
import { ApiEnvironment, IdFace, MemberFace, PhoneField, RecoveryCodes, RecoveryPhrase, ServerConnection } from './TypeLayouts';

interface AccountBodyProps {
  item: VaultItem;
  /** every item under the same name, when there's more than one (enables "primary") */
  peers?: VaultItem[];
}

/** Fields that a type shows in its own layout instead of the plain grid. */
const SHOWN_ELSEWHERE: Partial<Record<string, string[]>> = { codes: ['codes'], phrase: ['words'], api: ['env'], member: ['phone'] };

function TypeField({ item, f }: { item: VaultItem; f: FieldDef }) {
  return (
    <Field
      className={f.pair ? 'half' : f.multi && f.mono ? 'mono-notes' : undefined}
      label={f.label}
      value={fieldValue(item, f.k)}
      secret={f.secret}
      mask={f.mask}
      copy={f.copy}
      notes={f.multi}
      copyable={f.multi}
      plain={!f.mono}
      format={f.input === 'date' ? formatDate : undefined}
    />
  );
}

/**
 * One item's details and its actions (primary, Edit, Settings). Only sections with something in them are shown.
 */
export function AccountBody({ item, peers }: AccountBodyProps) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const type = typeOf(item);
  const elsewhere = SHOWN_ELSEWHERE[type] ?? [];
  const filled = TYPES[type].fields.filter(f => fieldValue(item, f.k) && !elsewhere.includes(f.k));
  const singles = filled.filter(f => !f.multi);
  const multis = filled.filter(f => f.multi);
  const custom = filledCustomFields(item);
  const notes = (item.notes ?? '').trim();
  const forever = useConfirmTap();
  const inTrash = !!item.deletedAt;

  const hasDetails = !!(item.user || item.pass) || filled.length > 0 || custom.length > 0 || !!notes
    || (type === 'codes' && !!fieldValue(item, 'codes')) || (type === 'phrase' && !!fieldValue(item, 'words'))
    || (type === 'api' && !!fieldValue(item, 'env')) || (type === 'member' && !!fieldValue(item, 'phone'));

  return (
    <>
      {type === 'login' && item.user && (
        <Field label={looksLikeEmail(item.user) ? 'Email' : 'Username'} value={item.user} />
      )}
      {type === 'login' && item.pass && <Field label="Password" value={item.pass} secret />}
      {type === 'card' && fieldValue(item, 'number') && <CardFace item={item} />}
      {type === 'id' && (fieldValue(item, 'number') || fieldValue(item, 'holder') || fieldValue(item, 'docType')) && <IdFace item={item} />}
      {type === 'member' && (fieldValue(item, 'number') || fieldValue(item, 'provider') || fieldValue(item, 'holder')) && <MemberFace item={item} />}
      {type === 'api' && <ApiEnvironment item={item} />}
      {type === 'server' && <ServerConnection item={item} />}
      {singles.length > 0 && (
        <div className="fgrid">
          {singles.map(f => <TypeField key={f.k} item={item} f={f} />)}
        </div>
      )}
      {multis.map(f => <TypeField key={f.k} item={item} f={f} />)}
      {type === 'codes' && <RecoveryCodes item={item} />}
      {type === 'phrase' && <RecoveryPhrase item={item} />}
      {type === 'member' && fieldValue(item, 'phone') && <PhoneField label="Provider phone" value={fieldValue(item, 'phone')} />}
      {custom.map(f => <CustomFieldView key={f.id} field={f} />)}
      {notes && (type === 'note'
        ? <Field label="Note" value={item.notes} notes secret />
        : <Field label="Notes" value={item.notes} notes copyable />)}
      {!hasDetails && <p className="hint nodetails">Nothing saved here yet. Choose Edit to add details.</p>}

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
