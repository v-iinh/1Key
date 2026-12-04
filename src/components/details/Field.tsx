import { useState, type ReactNode } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import { digits, last4, type MaskKey } from '../../lib/items';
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
  /** multi-line text: the buttons sit beside the label and the text gets the full width */
  notes?: boolean;
  /** copy even when it's multi-line and not secret */
  copyable?: boolean;
  /** proportional font instead of monospace */
  plain?: boolean;
  /** how to display the value when shown */
  format?: (value: string) => string;
  /** a line under the label (a security question's question) */
  aside?: ReactNode;
  /** what the clipboard toast calls it (defaults to the label) */
  copyName?: string;
}

interface FieldProps extends FieldOptions {
  label: string;
  value: string | undefined;
  className?: string;
}

/** A label and its value, with Show (for hidden values) and Copy buttons. */
export function Field({ label, value = '', secret, mask, copy, notes, copyable, plain, format, aside, copyName, className }: FieldProps) {
  const hideable = !!(secret || mask);
  const [shown, setShown] = useState(!hideable);
  const lower = label.toLowerCase();
  const canCopy = !!value && (!notes || secret || copyable);

  let display;
  if (!value) display = <div className="val none">None</div>;
  else if (shown) display = <div className={['val', notes && 'notes', plain && 'plain'].filter(Boolean).join(' ')}>{format ? format(value) : value}</div>;
  else if (mask === 'tail4') display = <><Dots count={Math.max(4, value.length - 4)} label={label} /><span className="val tail">{value.slice(-4)}</span></>;
  else if (mask) display = <><Dots count={Math.max(4, digits(value).length - 4)} label={label} /><span className="val tail">{last4(value)}</span></>;
  else display = <Dots count={notes ? 12 : Math.min(Math.max(value.length, 8), 24)} label={label} />;

  const toggleLabel = `${shown ? 'Hide' : 'Show'} ${lower}`;
  const buttons = (
    <>
      {value && hideable && <IconButton icon={shown ? 'eyeOff' : 'eye'} label={toggleLabel} onClick={() => setShown(s => !s)} />}
      {canCopy && (
        <IconButton icon="copy" label={`Copy ${lower}`}
          onClick={() => void copyToClipboard(copyName ?? label, copy === 'digits' ? digits(value) : value, { secret: hideable })} />
      )}
    </>
  );

  if (notes) {
    return (
      <div className={['row', 'multi', className].filter(Boolean).join(' ')}>
        <div className="k"><span>{label}</span><span className="k-acts">{buttons}</span></div>
        {aside && <div className="row-aside">{aside}</div>}
        <div className="v">{display}</div>
      </div>
    );
  }
  return (
    <div className={className ? `row ${className}` : 'row'}>
      <div className="k">{label}</div>
      {aside && <div className="row-aside">{aside}</div>}
      <div className="v">
        <div className="secretbox">{display}</div>
        {buttons}
      </div>
    </div>
  );
}
