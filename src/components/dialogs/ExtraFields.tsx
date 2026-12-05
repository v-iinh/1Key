import { useRef, useState, type ChangeEvent, type RefObject } from 'react';
import { FORMATS, type FieldDef } from '../../lib/items';
import { IconButton } from '../common/Buttons';

interface ExtraFieldsProps {
  fields: FieldDef[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** lets the form validate a field (card expiry) */
  inputRefs: RefObject<Record<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null>>;
}

/** The type-specific fields of the Add/Edit form (card number, expiry, routing number…). */
export function ExtraFields({ fields, values, onChange, inputRefs }: ExtraFieldsProps) {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const caret = useRef<{ key: string; pos: number } | null>(null);

  const handleInput = (f: FieldDef) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const target = e.target;
    let value = target.value;
    const fmt = f.input === 'date' ? 'date' : f.fmt;
    if (fmt) {
      value = FORMATS[fmt](value);
      if ('setCustomValidity' in target) target.setCustomValidity('');
    }
    if (f.upper && target instanceof HTMLInputElement) {
      // keep the cursor where it was while capitalising
      const pos = target.selectionStart ?? value.length;
      value = value.toUpperCase();
      caret.current = { key: f.k, pos };
      requestAnimationFrame(() => {
        const el = inputRefs.current[f.k];
        if (caret.current?.key === f.k && el instanceof HTMLInputElement) el.setSelectionRange(caret.current.pos, caret.current.pos);
      });
    }
    onChange(f.k, value);
  };

  return (
    <div className="fgrid" id="f-extra">
      {fields.filter(f => !f.when || f.when(values)).map(f => {
        const id = `x-${f.k}`;
        const hideable = !!(f.secret || f.mask);
        const shown = !!revealed[f.k];
        const setRef = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null) => {
          inputRefs.current[f.k] = el;
        };
        const common = {
          id, ref: setRef, autoComplete: 'off', spellCheck: false, value: values[f.k] ?? '', onChange: handleInput(f),
        };
        let control;
        if (f.choices) {
          control = (
            <select {...common}>
              <option value="">Choose…</option>
              {f.choices.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          );
        } else if (f.multi) {
          // a hidden multi-line value (a private key) is masked with dots until revealed
          control = <textarea {...common} rows={f.k === 'codes' ? 5 : 3} placeholder={f.ph}
            className={[f.mono && 'mono', hideable && !shown && 'masked'].filter(Boolean).join(' ') || undefined} />;
        } else {
          control = (
            <input
              {...common}
              type={hideable && !shown ? 'password' : f.input === 'tel' ? 'tel' : 'text'}
              placeholder={f.input === 'date' ? 'MM/DD/YYYY' : f.ph}
              inputMode={f.num || f.input === 'date' ? 'numeric' : f.input === 'tel' ? 'tel' : f.input === 'url' ? 'url' : undefined}
              className={f.mono || f.input === 'date' ? 'mono' : undefined}
              data-date={f.input === 'date' || undefined}
              autoCapitalize={f.upper ? 'characters' : undefined}
            />
          );
        }
        const label = `${shown ? 'Hide' : 'Show'} ${f.label.toLowerCase()}`;
        return (
          <div key={f.k} className={f.half ? 'fld half' : 'fld'}>
            <label htmlFor={id}>{f.label}</label>
            {hideable ? (
              <div className="reveal">
                {control}
                <IconButton icon={shown ? 'eyeOff' : 'eye'} label={label} extraClass="eye" onClick={() => {
                  setRevealed(r => ({ ...r, [f.k]: !r[f.k] }));
                  inputRefs.current[f.k]?.focus();
                }} />
              </div>
            ) : control}
            {(() => {
              const help = f.help?.(values[f.k] ?? '', values);
              return help ? <p className="cf-help">{help}</p> : null;
            })()}
          </div>
        );
      })}
    </div>
  );
}
