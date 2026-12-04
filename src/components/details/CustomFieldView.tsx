import { useEffect, useState, type CSSProperties } from 'react';
import { copyToClipboard } from '../../lib/clipboard';
import { endOfMonth, EXPIRING_SOON_DAYS, isExpiryField, nextRenewal, type CustomField } from '../../lib/items';
import { hostOf } from '../../lib/links';
import { parseTotp, secondsLeft, totpCode } from '../../lib/totp';
import { IconButton } from '../common/Buttons';
import { Field } from './Field';

const DAY = 864e5;

/** "08/29 · Expired", "08/29 · Expires soon" or just "08/29" */
function withExpiryStatus(value: string): string {
  const end = endOfMonth(value)?.getTime();
  if (end == null) return value;
  if (end < Date.now()) return `${value} · Expired`;
  return end - Date.now() < EXPIRING_SOON_DAYS * DAY ? `${value} · Expires soon` : value;
}

/** The live code for a two-factor setup key, with seconds left and a copy button. */
function TotpField({ field }: { field: CustomField }) {
  const config = parseTotp(field.value);
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!config) return;
    let alive = true;
    const tick = () => {
      setLeft(secondsLeft(config));
      void totpCode(config).then(c => alive && setCode(c));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [field.value]); // eslint-disable-line react-hooks/exhaustive-deps -- config is derived from the value
  const label = field.label || 'Two-factor code';
  if (!config) return <Field label={label} value="The setup key saved here isn’t valid. Edit it to fix it." plain />;
  const pretty = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
  return (
    <div className="row totp">
      <div className="k">{label}</div>
      <div className="v">
        <div className="secretbox"><div className="val totp-code" aria-live="polite">{pretty}</div></div>
        <span className={left <= 5 ? 'totp-left soon' : 'totp-left'} title="Seconds until the code changes" aria-label={`${left} seconds left`}
          style={{ '--left': `${(left / config.period) * 100}%` } as CSSProperties}>{left}</span>
        <IconButton icon="copy" label={`Copy ${label.toLowerCase()}`} onClick={() => void copyToClipboard(label, code, { secret: true })} />
      </div>
    </div>
  );
}

/** A website: the address as a link, with Open and Copy. */
function UrlField({ field }: { field: CustomField }) {
  const label = field.label || 'Website';
  return (
    <div className="row">
      <div className="k">{label}</div>
      <div className="v">
        <div className="secretbox">
          <a className="val plain link" href={field.value} target="_blank" rel="noopener noreferrer">{hostOf(field.value)}{new URL(field.value).pathname.replace(/\/$/, '')}</a>
        </div>
        <IconButton icon="external" label={`Open ${hostOf(field.value)}`} onClick={() => window.open(field.value, '_blank', 'noopener,noreferrer')} />
        <IconButton icon="copy" label={`Copy ${label.toLowerCase()}`} onClick={() => void copyToClipboard(label, field.value)} />
      </div>
    </div>
  );
}

/** Shows one custom field the way its kind needs. */
export function CustomFieldView({ field }: { field: CustomField }) {
  const label = field.label || 'Field';
  switch (field.kind) {
    case 'totp':
      return <TotpField field={field} />;
    case 'url':
      return field.value.startsWith('http') ? <UrlField field={field} /> : <Field label={label} value={field.value} plain />;
    case 'question':
      return <Field label={label} aside={field.question} value={field.value} secret copyName="Answer" />;
    case 'pin':
      return <Field label={label} value={field.value} secret />;
    case 'multiline':
      return <Field label={label} value={field.value} notes copyable secret={field.hidden} />;
    case 'renews': {
      const next = nextRenewal(field);
      const format = () => {
        if (!next) return field.value;
        const date = next.toLocaleDateString(undefined, { dateStyle: 'medium' });
        const days = Math.ceil((next.getTime() - Date.now()) / DAY);
        const when = days < 0 ? 'passed' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : days <= 60 ? `in ${days} days` : '';
        return [date, field.repeat && `every ${field.repeat === 'monthly' ? 'month' : 'year'}`, when].filter(Boolean).join(' · ');
      };
      return <Field label={label} value={field.value} plain format={format} />;
    }
    default:
      if (isExpiryField(field)) return <Field label={label} value={field.value} format={withExpiryStatus} />;
      return <Field label={label} value={field.value} secret={field.hidden} plain={!field.hidden} />;
  }
}
