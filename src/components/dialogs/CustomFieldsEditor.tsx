import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { dateToIso, FORMATS, type CustomField, type CustomKind } from '../../lib/items';
import { normalizeUrl } from '../../lib/links';
import { parseTotp, totpCode } from '../../lib/totp';
import { IconButton } from '../common/Buttons';
import { Icon, type IconName } from '../common/Icon';

/** What "Add field" offers. Plain text and hidden text have no kind; the rest change how the value works. */
export interface KindOption {
  key: string;
  kind?: CustomKind;
  hidden?: boolean;
  label: string;
  icon: IconName;
  hint: string;
  /** the field's starting label */
  defaultLabel: string;
}

export const FIELD_OPTIONS: KindOption[] = [
  { key: 'text', label: 'Text', icon: 'text', hint: 'Any value', defaultLabel: '' },
  { key: 'hidden', hidden: true, label: 'Hidden text', icon: 'lock', hint: 'Shown as dots', defaultLabel: '' },
  { key: 'pin', kind: 'pin', hidden: true, label: 'PIN', icon: 'hash', hint: 'Digits only', defaultLabel: 'PIN' },
  { key: 'question', kind: 'question', hidden: true, label: 'Security question', icon: 'question', hint: 'Question and answer', defaultLabel: 'Security question' },
  { key: 'url', kind: 'url', label: 'Website', icon: 'globe', hint: 'With an Open button', defaultLabel: 'Website' },
  { key: 'expiry', kind: 'expiry', label: 'Expires', icon: 'calendar', hint: 'MM/YY, watched', defaultLabel: 'Expires' },
  { key: 'renews', kind: 'renews', label: 'Renews', icon: 'restore', hint: 'A date, can repeat', defaultLabel: 'Renews' },
  { key: 'multiline', kind: 'multiline', label: 'Multi-line text', icon: 'lines', hint: 'An address, a list…', defaultLabel: '' },
];

/** Fields that can no longer be added from the tags but still show and edit (saved before the tag was removed). */
const LEGACY_KINDS: Partial<Record<CustomKind, { label: string; icon: IconName }>> = { totp: { label: 'Two-factor code', icon: 'timer' } };

/** The option key a field counts as (for ordering the tags by use). */
export const fieldOptionKey = (f: CustomField) => f.kind ?? (f.hidden ? 'hidden' : 'text');

export const kindIcon = (f: CustomField): IconName =>
  FIELD_OPTIONS.find(o => o.key === fieldOptionKey(f))?.icon ?? (f.kind && LEGACY_KINDS[f.kind]?.icon) ?? 'text';

/** A live preview of a two-factor code while you type its setup key. */
function TotpPreview({ value }: { value: string }) {
  const [code, setCode] = useState('');
  const config = parseTotp(value);
  useEffect(() => {
    if (!config) return;
    let alive = true;
    const tick = () => void totpCode(config).then(c => alive && setCode(c));
    tick();
    const timer = setInterval(tick, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps -- config is derived from value
  if (!value.trim()) return <p className="cf-help">Paste the setup key the site shows under “Can’t scan the code?”.</p>;
  if (!config) return <p className="cf-help bad">That isn’t a setup key. It’s letters A–Z and digits 2–7, or an otpauth:// link.</p>;
  return <p className="cf-help ok">Code now: <span className="mono">{code.replace(/(\d{3})(\d{3})/, '$1 $2')}</span></p>;
}

interface CustomFieldsEditorProps {
  fields: CustomField[];
  onChange: (fields: CustomField[]) => void;
  /** the tags, most used first */
  options: KindOption[];
}

/** The Add/Edit form's extra fields. */
export function CustomFieldsEditor({ fields, onChange, options }: CustomFieldsEditorProps) {
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const focusId = useRef<string | null>(null);

  // focus the field you just added (its label, or its value when the label is already filled)
  useEffect(() => {
    if (!focusId.current) return;
    const row = document.querySelector<HTMLElement>(`[data-field="${focusId.current}"]`);
    focusId.current = null;
    const name = row?.querySelector<HTMLInputElement>('.cf-name');
    (name && !name.value ? name : row?.querySelector<HTMLElement>('.cf-focus'))?.focus();
  }, [fields.length]);

  const update = (id: string, change: Partial<CustomField>) => onChange(fields.map(f => (f.id === id ? { ...f, ...change } : f)));
  const add = (option: KindOption) => {
    const id = crypto.randomUUID();
    focusId.current = id;
    onChange([...fields, { id, label: option.defaultLabel, value: '', ...(option.hidden ? { hidden: true } : {}), ...(option.kind ? { kind: option.kind } : {}) }]);
  };
  const toggleReveal = (id: string) => setRevealed(r => {
    const next = new Set(r);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <div className="cfields" id="f-custom">
      <div className="cf-label">Custom fields</div>
      {fields.map(f => {
        const name = f.label.trim() || 'this field';
        const masked = !!f.hidden && !revealed.has(f.id);
        const clear = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
          if ('setCustomValidity' in e.target) e.target.setCustomValidity('');
        };
        const revealButton = f.hidden && (
          <IconButton icon={masked ? 'eye' : 'eyeOff'} label={masked ? `Show ${name}` : `Hide ${name}`} extraClass="cf-hide"
            onClick={() => toggleReveal(f.id)} />
        );
        // plain text can be switched to hidden and back; kinds decide for themselves
        const hideToggle = !f.kind && (
          <IconButton icon={f.hidden ? 'lock' : 'unlock'} label={f.hidden ? `Stop hiding ${name}` : `Hide ${name}`}
            extraClass={f.hidden ? 'cf-hide on' : 'cf-hide'} aria-pressed={!!f.hidden} onClick={() => update(f.id, { hidden: !f.hidden })} />
        );
        let value;
        switch (f.kind) {
          case 'expiry':
            value = <input className="cf-focus mono" value={f.value} placeholder="MM/YY" inputMode="numeric" aria-label={`Date for ${name}`} data-expiry
              onChange={e => { clear(e); update(f.id, { value: FORMATS.exp(e.target.value) }); }} />;
            break;
          case 'renews':
            value = (
              <div className="cf-pair">
                <input className="cf-focus mono" value={f.value} placeholder="MM/DD/YYYY" inputMode="numeric" aria-label={`Date for ${name}`} data-date
                  onChange={e => { clear(e); update(f.id, { value: FORMATS.date(e.target.value) }); }} />
                <select value={f.repeat ?? ''} aria-label="Repeats" onChange={e => update(f.id, { repeat: (e.target.value || undefined) as CustomField['repeat'] })}>
                  <option value="">Once</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            );
            break;
          case 'pin':
            value = <input className="cf-focus mono" type={masked ? 'password' : 'text'} value={f.value} placeholder="Digits" inputMode="numeric" aria-label={`Value for ${name}`}
              autoComplete="off" onChange={e => update(f.id, { value: FORMATS.d12(e.target.value) })} />;
            break;
          case 'totp':
            value = <input className="cf-focus mono" type={masked ? 'password' : 'text'} value={f.value} placeholder="Setup key" aria-label={`Setup key for ${name}`}
              autoComplete="off" autoCapitalize="characters" spellCheck={false} data-totp onChange={e => { clear(e); update(f.id, { value: e.target.value }); }} />;
            break;
          case 'url':
            value = <input className="cf-focus" type="text" inputMode="url" value={f.value} placeholder="example.com" aria-label={`Address for ${name}`}
              autoComplete="off" autoCapitalize="off" spellCheck={false} data-url onChange={e => { clear(e); update(f.id, { value: e.target.value }); }} />;
            break;
          case 'question':
            value = <input className="cf-focus mono" type={masked ? 'password' : 'text'} value={f.value} placeholder="Answer" aria-label={`Answer for ${name}`}
              autoComplete="off" spellCheck={false} onChange={e => update(f.id, { value: e.target.value })} />;
            break;
          case 'multiline':
            value = null; // the text area gets its own full-width line below
            break;
          default:
            value = <input className={f.hidden ? 'cf-focus mono' : 'cf-focus'} type={masked ? 'password' : 'text'} value={f.value} placeholder="Value" aria-label={`Value for ${name}`}
              autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={e => update(f.id, { value: e.target.value })} />;
        }
        return (
          <div className={`cfield${f.kind ? ` k-${f.kind}` : ''}`} key={f.id} data-field={f.id}>
            <span className="cf-kind" title={FIELD_OPTIONS.find(o => o.key === fieldOptionKey(f))?.label ?? (f.kind && LEGACY_KINDS[f.kind]?.label) ?? 'Text'}><Icon name={kindIcon(f)} /></span>
            <input className="cf-name" value={f.label} placeholder="Label" aria-label="Field label" autoComplete="off" spellCheck={false}
              onChange={e => update(f.id, { label: e.target.value })} />
            {f.kind === 'question' && (
              <input className="cf-question cf-focus" value={f.question ?? ''} placeholder="The question, e.g. Name of your first school" aria-label="Question"
                autoComplete="off" onChange={e => update(f.id, { question: e.target.value })} />
            )}
            {value && <div className="cf-value">{value}</div>}
            {f.kind === 'multiline' && (
              <textarea className="cf-multi cf-focus" rows={3} value={f.value} placeholder="Value" aria-label={`Value for ${name}`}
                onChange={e => update(f.id, { value: e.target.value })} />
            )}
            <span className="cf-acts">
              {revealButton}
              {hideToggle}
              <IconButton icon="trash" label={`Remove ${name}`} extraClass="cf-remove" onClick={() => onChange(fields.filter(x => x.id !== f.id))} />
            </span>
            {f.kind === 'totp' && <div className="cf-under"><TotpPreview value={f.value} /></div>}
            {f.kind === 'expiry' && <div className="cf-under"><p className="cf-help">Shows under Filter › Expiring soon and in Console 90 days ahead.</p></div>}
            {f.kind === 'renews' && <div className="cf-under"><p className="cf-help">Console reminds you 30 days before{f.repeat ? `, every ${f.repeat === 'monthly' ? 'month' : 'year'}` : ''}.</p></div>}
          </div>
        );
      })}
      <div className="cf-add">
        <div className="cf-add-label">{fields.length ? 'Add another field' : 'Add a field'}</div>
        <div className="types cf-kinds" role="group" aria-label="Add a field">
          {options.map(o => (
            <button key={o.key} type="button" className="typebtn" title={o.hint} aria-label={`Add ${o.label.toLowerCase()} field: ${o.hint}`} onClick={() => add(o)}>
              <Icon name={o.icon} />{o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Checks the fields before saving; returns false (after pointing at the problem) if one is wrong. */
export function validateCustomFields(): boolean {
  for (const input of document.querySelectorAll<HTMLInputElement>('#f-custom input[data-expiry]')) {
    const month = Number(input.value.slice(0, 2));
    if (input.value && (input.value.length !== 5 || month < 1 || month > 12)) return fail(input, 'Use MM/YY, such as 08/29.');
  }
  for (const input of document.querySelectorAll<HTMLInputElement>('#f-custom input[data-date]')) {
    if (input.value.trim() && dateToIso(input.value) === null) return fail(input, 'Use MM/DD/YYYY, such as 12/10/2026.');
  }
  for (const input of document.querySelectorAll<HTMLInputElement>('#f-custom input[data-totp]')) {
    if (input.value.trim() && !parseTotp(input.value)) return fail(input, 'That isn’t a two-factor setup key.');
  }
  for (const input of document.querySelectorAll<HTMLInputElement>('#f-custom input[data-url]')) {
    if (input.value.trim() && !normalizeUrl(input.value)) return fail(input, 'Use a web address such as example.com.');
  }
  return true;
}

function fail(input: HTMLInputElement, message: string): false {
  input.setCustomValidity(message);
  input.reportValidity();
  return false;
}
