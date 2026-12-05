import { useEffect, useRef, useState } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { copyToClipboard } from '../../lib/clipboard';
import {
  endOfDay, fieldValue, isPhrase, isUsualPhraseLength, phraseHelp, recoveryCodeCounts, recoveryCodes, usedRecoveryCodes, type VaultItem,
} from '../../lib/items';
import { colorsFor, monogramColors, paintProps } from '../../lib/look';
import { IconButton } from '../common/Buttons';
import { Icon } from '../common/Icon';

const longDate = (iso: string) => endOfDay(iso)?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) ?? iso;

/** The picture at the top of an ID document: type, country, name, masked number and expiry. */
export function IdFace({ item }: { item: VaultItem }) {
  const colors = item.color ? colorsFor(item.color) : monogramColors(item.subject);
  const number = fieldValue(item, 'number');
  const expires = fieldValue(item, 'expires');
  return (
    <div className="cardface idface" aria-hidden="true" {...paintProps(colors)}>
      <div className="cf-top">
        <span className="id-type"><Icon name="idcard" />{fieldValue(item, 'docType') || 'ID document'}</span>
        <span className="cf-brand">{fieldValue(item, 'country')}</span>
      </div>
      <div className="id-name">{fieldValue(item, 'holder') || item.subject}</div>
      <div className="cf-bot">
        <span className="cf-exp">{number ? `\u2022\u2022\u2022\u2022 ${number.slice(-4)}` : '\u00a0'}</span>
        <span className="cf-exp">{expires ? `Expires ${longDate(expires)}` : ''}</span>
      </div>
    </div>
  );
}

/* ---------- membership / insurance ---------- */

/** The membership card: provider, kind, member name, number and valid-until date. */
export function MemberFace({ item }: { item: VaultItem }) {
  const colors = item.color ? colorsFor(item.color) : monogramColors(item.subject);
  const number = fieldValue(item, 'number');
  const until = fieldValue(item, 'expires');
  return (
    <div className="cardface memberface" aria-hidden="true" {...paintProps(colors)}>
      <div className="cf-top">
        <span className="id-type"><Icon name="member" />{fieldValue(item, 'kind') || 'Membership'}</span>
        <span className="cf-brand">{fieldValue(item, 'provider') || item.subject}</span>
      </div>
      <div className="id-name">{fieldValue(item, 'holder') || item.subject}</div>
      <div className="cf-bot">
        <span className="cf-exp">{number ? number : '\u00a0'}{fieldValue(item, 'group') ? ` · ${fieldValue(item, 'group')}` : ''}</span>
        <span className="cf-exp">{until ? `Valid until ${longDate(until)}` : ''}</span>
      </div>
    </div>
  );
}

/** A phone number with Call (opens the phone app) and Copy. */
export function PhoneField({ label, value }: { label: string; value: string }) {
  const dial = value.replace(/[^\d+]/g, '');
  return (
    <div className="row">
      <div className="k">{label}</div>
      <div className="v">
        <div className="secretbox"><a className="val plain link" href={`tel:${dial}`}>{value}</a></div>
        <IconButton icon="phone" label={`Call ${value}`} onClick={() => { location.href = `tel:${dial}`; }} />
        <IconButton icon="copy" label={`Copy ${label.toLowerCase()}`} onClick={() => void copyToClipboard(label, value)} />
      </div>
    </div>
  );
}

/* ---------- recovery codes and phrases ---------- */

const ARM_MS = 4000;

/**
 * Backup codes and recovery phrases, shown like any other field: a labelled box with Show and Copy inside it.
 * - Backup codes: tap a code to mark it used; Copy takes the next unused one.
 * - Recovery phrase: tap a word to see just that one; Copy asks twice, because the words shouldn't sit in a clipboard.
 */
export function RecoveryList({ item }: { item: VaultItem }) {
  const actions = useVaultActions();
  const phrase = isPhrase(item);
  const entries = recoveryCodes(item);
  const used = usedRecoveryCodes(item);
  const { total, left } = recoveryCodeCounts(item);
  const [all, setAll] = useState(false);
  const [peek, setPeek] = useState<ReadonlySet<number>>(new Set());
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(armTimer.current), []);
  if (!entries.length) return null;

  const nextUnused = entries.find(c => !used.has(c));
  const low = !phrase && left <= 2;
  const unusual = phrase && !isUsualPhraseLength(entries.length);
  const badge = phrase ? `${entries.length} words` : left ? `${left} of ${total} left` : 'All used';

  const tap = (i: number, code: string) => {
    if (phrase) {
      if (all) return;
      setPeek(p => {
        const next = new Set(p);
        if (next.has(i)) next.delete(i);
        else next.add(i);
        return next;
      });
    } else void actions.setCodeUsed(item, code, !used.has(code));
  };

  const copy = () => {
    if (!phrase) {
      if (nextUnused) void copyToClipboard('Recovery code', nextUnused, { secret: true });
      return;
    }
    if (!armed) {
      setArmed(true);
      clearTimeout(armTimer.current);
      armTimer.current = setTimeout(() => setArmed(false), ARM_MS);
      return;
    }
    clearTimeout(armTimer.current);
    setArmed(false);
    void copyToClipboard('Recovery phrase', entries.join(' '), { secret: true });
  };

  const copyLabel = phrase
    ? (armed ? 'Tap again to copy all the words' : 'Copy the phrase')
    : nextUnused ? `Copy the next unused code (number ${entries.indexOf(nextUnused) + 1})` : 'Every code is used';

  return (
    <div className="row recov">
      <div className="k">
        <span>{phrase ? 'Words' : 'Codes'}</span>
        <span className={low || unusual ? 'codes-left low' : 'codes-left'}>{badge}</span>
      </div>
      <div className="v">
        <ol className={phrase ? 'recov-grid words' : 'recov-grid'} aria-label={phrase ? 'Recovery phrase words' : 'Recovery codes'}>
          {entries.map((code, i) => {
            const isUsed = !phrase && used.has(code);
            const shown = all || peek.has(i);
            const label = phrase
              ? (shown ? `Word ${i + 1}: ${code}${all ? '' : '. Tap to hide it'}` : `Show word ${i + 1}`)
              : `${isUsed ? 'Used' : 'Unused'} code ${i + 1}${shown ? `: ${code}` : ''}. Tap to mark it ${isUsed ? 'unused' : 'used'}`;
            return (
              <li key={i}>
                <button type="button" className={['recov-cell', isUsed && 'used', shown && 'on'].filter(Boolean).join(' ')}
                  aria-pressed={phrase ? shown : isUsed} aria-label={label} onClick={() => tap(i, code)}>
                  <span className="recov-n">{isUsed ? <Icon name="check" w={3} /> : i + 1}</span>
                  <span className="recov-t">{shown ? code : '\u2022'.repeat(phrase ? 5 : Math.min(Math.max(code.length, 6), 10))}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <span className="recov-acts">
          <IconButton icon={all ? 'eyeOff' : 'eye'} label={all ? 'Hide all' : 'Show all'} onClick={() => { setAll(a => !a); setPeek(new Set()); }} />
          <IconButton icon="copy" label={copyLabel} extraClass={armed ? 'armed' : undefined} disabled={!phrase && !nextUnused} onClick={copy} />
        </span>
      </div>
      <p className={low || unusual ? 'row-help warn' : 'row-help'}>
        {phrase
          ? unusual ? phraseHelp(entries)
            : armed ? 'Tap copy again to copy all the words. They clear from the clipboard after 60 seconds.'
              : 'Tap a word to see just that one.'
          : low ? (left ? `Only ${left === 1 ? 'one code is' : `${left} codes are`} left. Make new ones soon.` : 'Every code is used. Make new ones in the account’s security settings.')
            : 'Tap a code once you’ve used it. Copy takes the next unused one.'}
      </p>
    </div>
  );
}
