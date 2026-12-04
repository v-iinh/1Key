import { useState } from 'react';
import { digits, last4, type MaskKey } from '../../lib/items';
import { notify } from '../../lib/notices';
import { describe } from '../../lib/text';
import { toast } from '../../lib/toast';
import { IconButton } from '../common/Buttons';

/**
 * Hidden values are drawn with a read-only password field, so the dots are exactly the ones you see when typing a
 * password. Masked numbers (cards, accounts) show dots for everything except the last four digits.
 */
function Dots({ count, label }: { count: number; label: string }) {
  return (
    <input
      className="val pw"
      type="password"
      readOnly
      tabIndex={-1}
      autoComplete="off"
      value={'x'.repeat(count)}
      aria-label={`${label} (hidden)`}
      style={{ width: `calc(${count}ch + ${(count * 0.12).toFixed(2)}em)` }}
    />
  );
}

export interface FieldOptions {
  secret?: boolean;
  mask?: MaskKey;
  copy?: 'digits';
  /** multi-line text (no copy button unless secret) */
  notes?: boolean;
  /** proportional font instead of monospace */
  plain?: boolean;
  /** how to display the value when shown */
  format?: (value: string) => string;
}

interface FieldProps extends FieldOptions {
  label: string;
  value: string | undefined;
  className?: string;
}

/** A label and its value, with Show (for hidden values) and Copy buttons. */
export function Field({ label, value = '', secret, mask, copy, notes, plain, format, className }: FieldProps) {
  const hideable = !!(secret || mask);
  const [shown, setShown] = useState(!hideable);
  const lower = label.toLowerCase();

  const copyValue = async () => {
    try {
      await navigator.clipboard.writeText(copy === 'digits' ? digits(value) : value);
      toast(`${label} copied`);
    } catch (error) {
      toast('Copy is blocked. Use Show instead.');
      notify('warning', 'Clipboard blocked', describe(error));
    }
  };

  let display;
  if (!value) display = <div className="val none">None</div>;
  else if (shown) display = <div className={['val', notes && 'notes', plain && 'plain'].filter(Boolean).join(' ')}>{format ? format(value) : value}</div>;
  else if (mask) display = <><Dots count={Math.max(4, digits(value).length - 4)} label={label} /><span className="val tail">{last4(value)}</span></>;
  else display = <Dots count={notes ? 12 : Math.min(Math.max(value.length, 8), 24)} label={label} />;

  const toggleLabel = `${shown ? 'Hide' : 'Show'} ${lower}`;
  return (
    <div className={className ? `row ${className}` : 'row'}>
      <div className="k">{label}</div>
      <div className="v">
        <div className="secretbox">{display}</div>
        {value && hideable && <IconButton icon={shown ? 'eyeOff' : 'eye'} label={toggleLabel} onClick={() => setShown(s => !s)} />}
        {value && (!notes || secret) && <IconButton icon="copy" label={`Copy ${lower}`} onClick={() => void copyValue()} />}
      </div>
    </div>
  );
}
