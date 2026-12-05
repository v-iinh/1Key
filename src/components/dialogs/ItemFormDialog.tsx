import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import {
  dateToIso, groupKey, isoToTyped, recoveryCodes, TYPES, typeOf, usedRecoveryCodes, type CustomField, type ItemType, type VaultItem,
} from '../../lib/items';
import { normalizeUrl } from '../../lib/links';
import { generatePassword } from '../../lib/password';
import { byName } from '../../lib/text';
import { useVaultUI } from '../../state/vaultUI';
import { Button, IconButton } from '../common/Buttons';
import { Icon } from '../common/Icon';
import { DialogHeader, Modal } from '../common/Modal';
import { byUse, fieldKindCounts, typesByUse } from '../../lib/usage';
import { CustomFieldsEditor, FIELD_OPTIONS, fieldOptionKey, validateCustomFields } from './CustomFieldsEditor';
import { ExtraFields } from './ExtraFields';

interface ItemFormDialogProps {
  editing?: VaultItem;
  /** prefilled name ("Add another … here") */
  subject?: string;
  type?: ItemType;
}

const DESKTOP = '(min-width:861px)';

/** An item's type fields as the form shows them (dates as MM/DD/YYYY). */
function toFormValues(type: ItemType, fields: Record<string, string> | undefined): Record<string, string> {
  const values = { ...(fields ?? {}) };
  for (const f of TYPES[type].fields) if (f.input === 'date' && values[f.k]) values[f.k] = isoToTyped(values[f.k]);
  // a new set of recovery codes starts as backup codes
  if (type === 'codes' && !values.codeKind) values.codeKind = 'Backup codes';
  return values;
}

/** Add or edit an item. Only the name is required. */
export function ItemFormDialog({ editing, subject: presetSubject, type: presetType }: ItemFormDialogProps) {
  const ui = useVaultUI();
  const actions = useVaultActions();
  const [type, setType] = useState<ItemType>(editing ? typeOf(editing) : presetType ?? 'login');
  const [subject, setSubject] = useState(editing?.subject ?? presetSubject ?? '');
  const [user, setUser] = useState(editing?.user ?? '');
  const [pass, setPass] = useState(editing?.pass ?? '');
  const [showPass, setShowPass] = useState(false);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [extra, setExtra] = useState<Record<string, string>>(() => toFormValues(editing ? typeOf(editing) : presetType ?? 'login', editing?.fields));
  // dates show as MM/DD/YYYY while editing
  const [custom, setCustom] = useState<CustomField[]>(() =>
    (editing?.custom ?? []).map(f => ({ ...f, ...(f.kind === 'renews' ? { value: isoToTyped(f.value) } : {}) })));
  // types and field tags, most used first (worked out once, so nothing moves while the form is open)
  const [typeOrder] = useState(() => typesByUse(ui.entries));
  const [fieldOrder] = useState(() => {
    const counts = fieldKindCounts(ui.entries, fieldOptionKey);
    return byUse(FIELD_OPTIONS, o => counts.get(o.key) ?? 0);
  });
  const extraRefs = useRef<Record<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null>>({});
  const subjectRef = useRef<HTMLInputElement>(null);
  const userRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const T = TYPES[type];

  /** A strong password offered (as faded text) while the password field is empty. Tab accepts it. */
  const [suggestion, setSuggestion] = useState('');
  const passEmpty = pass === '';
  useEffect(() => {
    // a fresh suggestion each time the field is emptied or the type changes
    setSuggestion(!editing && type === 'login' && passEmpty ? generatePassword(20, true) : '');
  }, [editing, type, passEmpty]);

  /** The first saved name of this type that starts with what you've typed. Tab accepts it. */
  const completion = useMemo(() => {
    if (!subject) return '';
    const names = [...new Set(ui.entries.filter(e => typeOf(e) === type).map(e => e.subject.trim()).filter(Boolean))].sort(byName);
    return names.find(name => name.length > subject.length && name.toLowerCase().startsWith(subject.toLowerCase())) ?? '';
  }, [subject, type, ui.entries]);

  const sameName = useMemo(() => {
    const key = subject.trim() ? `${type}:${subject.trim().toLowerCase()}` : '';
    return key ? ui.entries.filter(e => e.id !== editing?.id && groupKey(e) === key).length : 0;
  }, [subject, type, ui.entries, editing]);

  // On desktop, focus where you'd start typing.
  useEffect(() => {
    if (!matchMedia(DESKTOP).matches) return;
    if (presetSubject && !editing) {
      if (type === 'login') userRef.current?.focus();
      else (Object.values(extraRefs.current).find(Boolean) ?? notesRef.current)?.focus();
    } else subjectRef.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only when the dialog opens

  const chooseType = (next: ItemType) => {
    if (next !== type) setExtra(toFormValues(next, editing && typeOf(editing) === next ? editing.fields : undefined));
    setType(next);
  };

  const onTypeKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = typeOrder.indexOf(type) + (e.key === 'ArrowRight' ? 1 : -1);
    const next = typeOrder[(i + typeOrder.length) % typeOrder.length];
    chooseType(next);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`#f-types [data-type="${next}"]`)?.focus());
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const exp = extraRefs.current.exp;
    if (type === 'card' && exp instanceof HTMLInputElement && exp.value) {
      const month = Number(exp.value.slice(0, 2));
      if (exp.value.length !== 5 || month < 1 || month > 12) {
        exp.setCustomValidity('Use MM/YY, such as 08/29.');
        exp.reportValidity();
        return;
      }
    }
    if (!validateCustomFields()) return;
    // typed dates must be real dates
    for (const f of T.fields.filter(x => x.input === 'date')) {
      const input = extraRefs.current[f.k];
      if (input instanceof HTMLInputElement && input.value && dateToIso(input.value) === null) {
        input.setCustomValidity('Use MM/DD/YYYY, such as 02/15/2027.');
        input.reportValidity();
        return;
      }
    }
    const name = subject.trim();
    if (!name) return;
    const data: Omit<VaultItem, 'id'> = { type, subject: name, notes: notes.trim(), updated: Date.now() };
    data.custom = custom
      .map(f => ({
        ...f, label: f.label.trim(),
        ...(f.kind === 'url' && f.value.trim() ? { value: normalizeUrl(f.value) ?? f.value.trim() } : {}),
        ...(f.kind === 'renews' ? { value: dateToIso(f.value) ?? '' } : {}),
      }))
      .filter(f => f.value.trim() || (f.kind === 'question' && (f.question ?? '').trim()));
    if (type === 'login') {
      data.user = user.trim();
      data.pass = pass;
    } else {
      // (fields hidden by the current choices, like a phrase's passphrase on backup codes, aren't saved)
      const fields: Record<string, string> = Object.fromEntries(T.fields
        .filter(f => !f.when || f.when(extra))
        .map(f => [f.k, f.input === 'date' ? dateToIso(extra[f.k] ?? '') ?? '' : (extra[f.k] ?? '').trim()])
        .filter(([, v]) => v));
      if (type === 'codes' && editing) {
        // keep the "used" marks for codes that are still in the list
        const kept = recoveryCodes({ ...editing, fields });
        const used = [...usedRecoveryCodes(editing)].filter(c => kept.includes(c));
        if (used.length) fields.used = used.join('\n');
      }
      data.fields = fields;
    }
    void actions.saveItem(editing, data);
  };

  const passLabel = showPass ? 'Hide password' : 'Show password';

  return (
    <Modal id="dlg" titleId="dlgTitle" onClose={ui.closeDialog} keepOnceTyped>
      <form id="entryForm" method="dialog" autoComplete="off" onSubmit={submit}>
        <DialogHeader
          titleId="dlgTitle"
          title={`${editing ? 'Edit' : 'Add'} ${T.noun}`}
          subtitleId="dlgSub"
          subtitle={editing ? 'Changes are encrypted before they’re saved.' : 'Choose a type, then fill in what you have. Only the name is required.'}
          closeId="closeEntry"
          onClose={ui.closeDialog}
        />
        <div className="db">
          <div className={editing ? 'types hidden' : 'types'} id="f-types" role="radiogroup" aria-label="Item type" onKeyDown={onTypeKeys}>
            {typeOrder.map(t => (
              <button key={t} className="typebtn" type="button" data-type={t} role="radio" aria-checked={t === type} tabIndex={t === type ? 0 : -1} onClick={() => chooseType(t)}>
                <Icon name={TYPES[t].icon} />{TYPES[t].short ?? TYPES[t].plural}
              </button>
            ))}
          </div>

          <label htmlFor="f-subject" id="f-subjectLabel">{T.nameLabel}</label>
          <div className="suggest-wrap">
            <input
              id="f-subject"
              ref={subjectRef}
              placeholder={T.namePh}
              required
              value={subject}
              onChange={e => setSubject(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Tab' && !e.shiftKey && completion) {
                  e.preventDefault();
                  setSubject(completion);
                }
              }}
            />
            <span className={completion ? 'suggest-ghost' : 'suggest-ghost hidden'} id="nameSuggestion" aria-hidden="true">
              <span id="nameSuggestionPrefix">{subject}</span>
              <span className="suffix" id="nameSuggestionSuffix">{completion ? completion.slice(subject.length) : ''}</span>
            </span>
          </div>
          <p className={sameName ? 'note' : 'note hidden'} id="dupNote">
            {sameName > 0 && `You already have ${sameName === 1 ? `a ${T.noun}` : `${sameName} ${T.plural.toLowerCase()}`} with this name. This one will be grouped with ${sameName === 1 ? 'it' : 'them'}.`}
          </p>

          <div id="f-login" className={type === 'login' ? undefined : 'hidden'}>
            <label htmlFor="f-user">Username or email</label>
            <input id="f-user" ref={userRef} autoComplete="off" autoCapitalize="off" spellCheck={false} value={user} onChange={e => setUser(e.target.value)} />
            <label htmlFor="f-pass">Password</label>
            <div className="passwrap suggest-wrap reveal">
              <input
                id="f-pass"
                ref={passRef}
                type={showPass ? 'text' : 'password'}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={pass}
                onChange={e => setPass(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Tab' && !e.shiftKey && suggestion && !pass) {
                    e.preventDefault();
                    setPass(suggestion);
                  }
                }}
              />
              <span className={suggestion ? 'suggest-ghost' : 'suggest-ghost hidden'} id="passSuggestion" aria-hidden="true">
                <span className="suffix" id="passSuggestionText">{suggestion}</span>
              </span>
              <IconButton icon={showPass ? 'eyeOff' : 'eye'} label={passLabel} extraClass="eye" onClick={() => {
                setShowPass(s => !s);
                passRef.current?.focus();
              }} />
            </div>
          </div>

          <ExtraFields key={type} fields={T.fields} values={extra} onChange={(k, v) => setExtra(x => ({ ...x, [k]: v }))} inputRefs={extraRefs} />

          <CustomFieldsEditor fields={custom} onChange={setCustom} options={fieldOrder} />

          <label htmlFor="f-notes" id="f-notesLabel">{type === 'note' ? 'Note' : 'Notes'}</label>
          <textarea id="f-notes" ref={notesRef} placeholder={T.notesPh} rows={type === 'note' ? 8 : 3} className={type === 'note' ? 'big' : undefined}
            value={notes} onChange={e => setNotes(e.target.value)} />
        </div>
        <div className="df">
          <Button variant="ghost" id="cancelEntry" icon="x" onClick={ui.closeDialog}>Cancel</Button>
          <Button type="submit" icon="check">Save</Button>
        </div>
      </form>
    </Modal>
  );
}
