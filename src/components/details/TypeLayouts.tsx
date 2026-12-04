import { useState } from 'react';
import { useVaultActions } from '../../hooks/useVaultActions';
import { copyToClipboard } from '../../lib/clipboard';
import {
  endOfDay, envLines, envValue, fieldValue, isUsualPhraseLength, phraseHelp, phraseWords, recoveryCodeCounts, recoveryCodes, sshCommand,
  usedRecoveryCodes, type VaultItem,
} from '../../lib/items';
import { colorsFor, monogramColors, paintProps } from '../../lib/look';
import { plural } from '../../lib/text';
import { Button, IconButton } from '../common/Buttons';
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

/** A server's connection line ("ssh -p 2222 me@host") with a copy button. */
export function ServerConnection({ item }: { item: VaultItem }) {
  const command = sshCommand(item);
  if (!command) return null;
  return (
    <div className="row conn">
      <div className="k">Connect</div>
      <div className="v">
        <div className="secretbox"><code className="val">{command}</code></div>
        <IconButton icon="terminalCopy" label="Copy SSH command" onClick={() => void copyToClipboard('SSH command', command)} />
      </div>
    </div>
  );
}

/** Recovery codes as a grid: copy one, tick it off when you've used it. */
export function RecoveryCodes({ item }: { item: VaultItem }) {
  const actions = useVaultActions();
  const [shown, setShown] = useState(false);
  const codes = recoveryCodes(item);
  const used = usedRecoveryCodes(item);
  const { total, left } = recoveryCodeCounts(item);
  if (!total) return null;
  const low = left <= 2;
  return (
    <div className="row codes">
      <div className="k">
        <span>Codes</span>
        <span className={low ? 'codes-left low' : 'codes-left'}>{left ? `${left} of ${total} left` : 'All used'}</span>
      </div>
      <div className="codes-grid" role="list">
        {codes.map(code => {
          const isUsed = used.has(code);
          return (
            <div key={code} role="listitem" className={isUsed ? 'code used' : 'code'}>
              <button type="button" className="code-check" aria-pressed={isUsed} aria-label={isUsed ? `Mark ${shown ? code : 'this code'} as unused` : `Mark ${shown ? code : 'this code'} as used`}
                title={isUsed ? 'Used. Click to mark unused' : 'Mark as used'} onClick={() => void actions.setCodeUsed(item, code, !isUsed)}>
                {isUsed && <Icon name="check" w={3} />}
              </button>
              <span className="code-t">{shown ? code : '\u2022'.repeat(Math.min(Math.max(code.length, 6), 12))}</span>
              {!isUsed && (
                <IconButton icon="copy" label="Copy this code" extraClass="code-copy" onClick={() => void copyToClipboard('Recovery code', code, { secret: true })} />
              )}
            </div>
          );
        })}
      </div>
      <div className="codes-foot">
        <Button variant="ghost sm" icon={shown ? 'eyeOff' : 'eye'} onClick={() => setShown(s => !s)}>{shown ? 'Hide codes' : 'Show codes'}</Button>
        {low && <span className="codes-warn">{left ? `Only ${plural(left, 'code', 'codes')} left. Make new ones soon.` : 'Make new codes in the account’s security settings.'}</span>}
      </div>
    </div>
  );
}

/* ---------- recovery phrase ---------- */

/**
 * The words in a numbered grid. All are hidden; tap one to see just that word, or Show all. Copying is off unless
 * you turn it on for this view, because a phrase shouldn't sit in the clipboard; if you do, it clears like a password.
 */
export function RecoveryPhrase({ item }: { item: VaultItem }) {
  const words = phraseWords(item);
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const [all, setAll] = useState(false);
  const [copyOn, setCopyOn] = useState(false);
  if (!words.length) return null;
  const toggle = (i: number) => setRevealed(r => {
    const next = new Set(r);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    return next;
  });
  const unusual = !isUsualPhraseLength(words.length);
  return (
    <div className="row phrase-row">
      <div className="k">
        <span>Words</span>
        <span className={unusual ? 'codes-left low' : 'codes-left'}>{words.length} words</span>
      </div>
      <ol className={copyOn ? 'phrase-grid' : 'phrase-grid nocopy'} aria-label="Recovery phrase words">
        {words.map((w, i) => {
          const shown = all || revealed.has(i);
          return (
            <li key={i}>
              <button type="button" className={shown ? 'word on' : 'word'} aria-pressed={shown}
                aria-label={shown ? `Word ${i + 1}: ${w}. Hide it` : `Show word ${i + 1}`} onClick={() => toggle(i)}>
                <span className="word-n">{i + 1}</span>
                <span className="word-t">{shown ? w : '\u2022\u2022\u2022\u2022\u2022'}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {unusual && <p className="codes-warn">{phraseHelp(words)}</p>}
      <div className="codes-foot">
        <Button variant="ghost sm" icon={all ? 'eyeOff' : 'eye'} onClick={() => { setAll(a => !a); setRevealed(new Set()); }}>{all ? 'Hide all' : 'Show all'}</Button>
        {copyOn ? (
          <Button variant="ghost sm" icon="copy" onClick={() => void copyToClipboard('Recovery phrase', words.join(' '), { secret: true })}>Copy words</Button>
        ) : (
          <Button variant="ghost sm" icon="lock" onClick={() => setCopyOn(true)}>Allow copying</Button>
        )}
      </div>
      <p className="hint">{copyOn
        ? 'Copied words clear from the clipboard after 60 seconds. Paste them only into the wallet you trust.'
        : 'Copying is off, so the phrase can’t end up in your clipboard. Tap a word to see just that one.'}</p>
    </div>
  );
}

/* ---------- API credential ---------- */

/** The environment, and the credential as .env lines (values masked) with a copy button. */
export function ApiEnvironment({ item }: { item: VaultItem }) {
  const lines = envLines(item);
  const env = fieldValue(item, 'env');
  return (
    <>
      {env && <div className={`envbadge env-${env.toLowerCase()}`}><span className="dotmark" />{env}</div>}
      {lines.length > 0 && (
        <div className="row envrow">
          <div className="k"><span>.env</span>
            <span className="k-acts">
              <IconButton icon="copy" label="Copy as .env lines"
                onClick={() => void copyToClipboard('.env lines', `${lines.map(l => `${l.name}=${envValue(l.value)}`).join('\n')}\n`, { secret: true })} />
            </span>
          </div>
          <pre className="v envblock">{lines.map(l => (
            <span key={l.name} className="envline"><span className="envname">{l.name}</span>=<span className="envval">{l.name.endsWith('_BASE_URL') ? l.value : '\u2022'.repeat(10)}</span>{'\n'}</span>
          ))}</pre>
        </div>
      )}
    </>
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
