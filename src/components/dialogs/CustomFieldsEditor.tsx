import { useEffect, useRef } from 'react';
import { FORMATS, type CustomField } from '../../lib/items';
import { Button, IconButton } from '../common/Buttons';

/** One-tap starting points for common extra fields. "Expires" is a date the filters and notifications watch. */
const PRESETS: { label: string; hidden: boolean; kind?: CustomField['kind'] }[] = [
  { label: 'Expires', hidden: false, kind: 'expiry' },
  { label: 'Security question', hidden: true },
  { label: 'PIN', hidden: true },
];

interface CustomFieldsEditorProps {
  fields: CustomField[];
  onChange: (fields: CustomField[]) => void;
}

/** The Add/Edit form's extra fields: a label and a value each, optionally hidden. */
export function CustomFieldsEditor({ fields, onChange }: CustomFieldsEditorProps) {
  const focusId = useRef<string | null>(null);

  // focus the label of a field you just added
  useEffect(() => {
    if (!focusId.current) return;
    const el = document.querySelector<HTMLInputElement>(`[data-field="${focusId.current}"] .cf-name`);
    focusId.current = null;
    if (el && !el.value) el.focus();
    else el?.closest('.cfield')?.querySelector<HTMLInputElement>('.cf-value input')?.focus();
  }, [fields.length]);

  const update = (id: string, change: Partial<CustomField>) => onChange(fields.map(f => (f.id === id ? { ...f, ...change } : f)));
  const add = (label = '', hidden = false, kind?: CustomField['kind']) => {
    const id = crypto.randomUUID();
    focusId.current = id;
    onChange([...fields, { id, label, value: '', hidden, ...(kind ? { kind } : {}) }]);
  };
  const unused = PRESETS.filter(p => !fields.some(f => f.label.trim().toLowerCase() === p.label.toLowerCase()));

  return (
    <div className="cfields" id="f-custom">
      <div className="cf-label">Custom fields</div>
      {fields.map(f => {
        const name = f.label.trim() || 'this field';
        const expiry = f.kind === 'expiry';
        return (
          <div className="cfield" key={f.id} data-field={f.id}>
            <input className="cf-name" value={f.label} placeholder="Label" aria-label="Field label" autoComplete="off" spellCheck={false}
              onChange={e => update(f.id, { label: e.target.value })} />
            <div className="cf-value">
              <input type={f.hidden ? 'password' : 'text'} value={f.value} placeholder={expiry ? 'MM/YY' : 'Value'} aria-label={`Value for ${name}`}
                autoComplete="off" autoCapitalize="off" spellCheck={false} className={f.hidden || expiry ? 'mono' : undefined}
                inputMode={expiry ? 'numeric' : undefined} data-expiry={expiry || undefined}
                onChange={e => {
                  e.target.setCustomValidity('');
                  update(f.id, { value: expiry ? FORMATS.exp(e.target.value) : e.target.value });
                }} />
            </div>
            <IconButton icon={f.hidden ? 'lock' : 'unlock'} label={f.hidden ? `Stop hiding ${name}` : `Hide ${name}`}
              extraClass={f.hidden ? 'cf-hide on' : 'cf-hide'} aria-pressed={!!f.hidden} onClick={() => update(f.id, { hidden: !f.hidden })} />
            <IconButton icon="trash" label={`Remove ${name}`} extraClass="cf-remove" onClick={() => onChange(fields.filter(x => x.id !== f.id))} />
          </div>
        );
      })}
      <div className="cf-add">
        <Button variant="ghost sm" icon="plus" onClick={() => add()}>Add field</Button>
        {unused.map(p => (
          <button key={p.label} type="button" className="chip2" onClick={() => add(p.label, p.hidden, p.kind)}>
            <span className="t">{p.label}</span>
          </button>
        ))}
      </div>
      {fields.some(f => f.kind === 'expiry') && <p className="note">Expires dates are watched like a card’s: the item shows under Filter › Expiring soon and in Console notifications 90 days ahead.</p>}
      {fields.some(f => f.hidden) && <p className="note">Hidden values show as dots until you choose Show, and clear from the clipboard after copying.</p>}
    </div>
  );
}
