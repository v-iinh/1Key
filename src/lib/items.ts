import type { IconName } from '../components/common/icons';

/**
 * The vault's item model. Every item has a type; items saved before types existed count as logins.
 * Logins keep user/pass on the item itself; every other type keeps its values in `fields`.
 */
export type ItemType = 'login' | 'card' | 'bank' | 'id' | 'member' | 'server' | 'api' | 'codes' | 'phrase' | 'note';

/** An extra labelled value you add to any item (a security question, a PIN, a recovery email…). */
/**
 * A custom field's kind, when it changes how the value is entered, shown or used. Plain fields have no kind.
 * - expiry: MM/YY; feeds Expired / Expiring soon and notifications
 * - renews: a date (YYYY-MM-DD), optionally repeating; feeds Renews soon and notifications
 * - totp: a two-factor setup key; shows the live 6-digit code
 * - url: a web address with an Open button
 * - question: a security question (shown) and its answer (hidden)
 * - pin: digits only, number keypad, hidden by default
 * - multiline: a text area, shown with the full width
 */
export type CustomKind = 'expiry' | 'renews' | 'totp' | 'url' | 'question' | 'pin' | 'multiline';

export interface CustomField {
  id: string;
  label: string;
  value: string;
  /** shown as dots until revealed, and wiped from the clipboard after copying */
  hidden?: boolean;
  kind?: CustomKind;
  /** kind "question": the question itself (the answer is the value) */
  question?: string;
  /** kind "renews": roll the date forward after it passes */
  repeat?: 'monthly' | 'yearly';
}

export interface VaultItem {
  id: string;
  /** Older vaults may still hold "identity" items until migrate() converts them. */
  type?: ItemType | 'identity';
  subject: string;
  user?: string;
  pass?: string;
  notes?: string;
  fields?: Record<string, string>;
  /** extra fields, in the order you added them */
  custom?: CustomField[];
  /** Icon and color belong to a name (see groupKey); every item with that name shares them. */
  icon?: string;
  color?: string;
  folder?: string;
  archived?: boolean;
  primary?: boolean;
  updated?: number;
  /** In the Trash since this time (ms). Removed for good TRASH_DAYS later. */
  deletedAt?: number;
}

/** Items stay in the Trash this long before they're deleted for good. */
export const TRASH_DAYS = 7;
const DAY_MS = 864e5;

/** When a trashed item will be deleted for good. */
export function purgeTime(item: VaultItem): number {
  return (item.deletedAt ?? 0) + TRASH_DAYS * DAY_MS;
}

/** "6d", "5h": the short countdown on a Trash tile, and whether it's in the last day. */
export function trashCountdown(item: VaultItem, now = Date.now()): { short: string; urgent: boolean } {
  const left = purgeTime(item) - now;
  if (left < DAY_MS) return { short: `${Math.max(1, Math.ceil(left / 36e5))}h`, urgent: true };
  return { short: `${Math.ceil(left / DAY_MS)}d`, urgent: false };
}

/** "Deleted for good in 3 days", for the Trash. */
export function trashTimeLeft(item: VaultItem, now = Date.now()): string {
  const days = Math.ceil((purgeTime(item) - now) / DAY_MS);
  if (days <= 1) {
    const hours = Math.max(1, Math.ceil((purgeTime(item) - now) / 36e5));
    return hours >= 24 ? 'Deleted for good tomorrow' : `Deleted for good in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  return `Deleted for good in ${days} days`;
}

/** Items stay in "Expiring soon" for this many days before their expiry date. */
export const EXPIRING_SOON_DAYS = 90;

/** The end of an MM/YY month, or null if the text isn't MM/YY. */
export function endOfMonth(mmYY: string): Date | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(mmYY.trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return null;
  return new Date(2000 + Number(m[2]), Number(m[1]), 0, 23, 59, 59);
}

/**
 * Dates are typed as MM/DD/YYYY (like a card's MM/YY) and stored as YYYY-MM-DD, so exports and old items keep
 * working. These convert between the two; both return '' for empty and null for something that isn't a real date.
 */
export function dateToIso(typed: string): string | null {
  const text = typed.trim();
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return validIso(text);
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  return m ? validIso(`${m[3]}-${m[1]}-${m[2]}`) : null;
}

export function isoToTyped(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? `${m[2]}/${m[3]}/${m[1]}` : iso;
}

function validIso(iso: string): string | null {
  const [y, mo, d] = iso.split('-').map(Number);
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && y >= 1900 && y <= 2200 ? iso : null;
}

/** The end of a day (YYYY-MM-DD, or MM/DD/YYYY), or null. */
export function endOfDay(date: string): Date | null {
  const iso = dateToIso(date);
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59);
}

/** Days before a renewal date that it counts as "Renews soon". */
export const RENEWS_SOON_DAYS = 30;

/**
 * The next renewal for a "renews" field: the date itself, or for a repeating one, the first repeat that hasn't
 * passed yet.
 */
export function nextRenewal(field: CustomField, now = Date.now()): Date | null {
  const start = endOfDay(field.value);
  if (!start || field.kind !== 'renews') return null;
  if (!field.repeat || start.getTime() >= now) return start;
  const next = new Date(start);
  const day = start.getDate();
  while (next.getTime() < now) {
    if (field.repeat === 'yearly') next.setFullYear(next.getFullYear() + 1);
    else {
      next.setDate(1);
      next.setMonth(next.getMonth() + 1);
      // the 31st renews on the last day of shorter months
      next.setDate(Math.min(day, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
    }
  }
  return next;
}

/** The soonest upcoming renewal on an item, if any field renews within RENEWS_SOON_DAYS. */
export function renewsSoon(item: VaultItem, now = Date.now()): { field: CustomField; date: Date } | null {
  let best: { field: CustomField; date: Date } | null = null;
  for (const field of item.custom ?? []) {
    const date = nextRenewal(field, now);
    if (!date || date.getTime() < now || date.getTime() - now > RENEWS_SOON_DAYS * DAY_MS) continue;
    if (!best || date < best.date) best = { field, date };
  }
  return best;
}

/** A custom field holding an expiry date: added as "Expires", or imported with a label like "Expiry". */
export function isExpiryField(field: CustomField): boolean {
  return field.kind === 'expiry' || (/^(expires?|expiry|expiration|expiration date|valid until)$/i.test(field.label.trim()) && !!endOfMonth(field.value));
}

/** The earliest expiry date on an item: a card's Expires field, or an "Expires" custom field. */
export function itemExpiry(item: VaultItem): Date | null {
  const dates = [
    typeOf(item) === 'card' ? endOfMonth(item.fields?.exp ?? '') : null,
    typeOf(item) === 'id' || typeOf(item) === 'member' ? endOfDay(item.fields?.expires ?? '') : null,
    ...(item.custom ?? []).filter(isExpiryField).map(f => endOfMonth(f.value)),
  ].filter((d): d is Date => !!d);
  return dates.length ? new Date(Math.min(...dates.map(d => d.getTime()))) : null;
}

export type ExpiryStatus = 'expired' | 'soon' | null;

export function expiryStatus(item: VaultItem, now = Date.now()): ExpiryStatus {
  const end = itemExpiry(item)?.getTime();
  if (end == null) return null;
  if (end < now) return 'expired';
  return end - now < EXPIRING_SOON_DAYS * DAY_MS ? 'soon' : null;
}

export type FormatKey = 'card' | 'exp' | 'date' | 'ssn' | 'd4' | 'd5' | 'd8' | 'd9' | 'd12' | 'd17';
/** last4: dots then the last four digits; tail4: dots then the last four characters (letters allowed) */
export type MaskKey = 'last4' | 'tail4' | 'ssn';

export interface FieldDef {
  k: string;
  label: string;
  /** monospace value */
  mono?: boolean;
  /** hidden except the last four digits */
  mask?: MaskKey;
  /** fully hidden until revealed */
  secret?: boolean;
  fmt?: FormatKey;
  /** numeric keypad on phones */
  num?: boolean;
  ph?: string;
  /** half width in the form */
  half?: boolean;
  /** half width in the details sheet */
  pair?: boolean;
  choices?: string[];
  upper?: boolean;
  copy?: 'digits';
  multi?: boolean;
  input?: 'text' | 'date' | 'tel' | 'url';
  /** a line under the field in the form, worked out from what's typed (a word count, say) */
  help?: (value: string) => string;
}

export interface TypeDef {
  label: string;
  plural: string;
  short?: string;
  noun: string;
  icon: IconName;
  nameLabel: string;
  namePh: string;
  notesPh: string;
  fields: FieldDef[];
}

export const TYPES: Record<ItemType, TypeDef> = {
  login: {
    label: 'Login', plural: 'Logins', noun: 'login', icon: 'key',
    nameLabel: 'Name', namePh: 'e.g. GitHub', notesPh: 'Recovery codes, security questions',
    fields: [],
  },
  card: {
    label: 'Payment card', plural: 'Payment cards', short: 'Cards', noun: 'card', icon: 'card',
    nameLabel: 'Card name', namePh: 'e.g. Chase Sapphire', notesPh: 'Rewards, issuer phone number',
    fields: [
      { k: 'holder', label: 'Name on card' },
      { k: 'number', label: 'Card number', mono: true, mask: 'last4', fmt: 'card', num: true, copy: 'digits' },
      { k: 'exp', pair: true, label: 'Expires', mono: true, fmt: 'exp', num: true, ph: 'MM/YY', half: true },
      { k: 'cvv', pair: true, label: 'Security code', mono: true, secret: true, fmt: 'd4', num: true, half: true },
      { k: 'pin', pair: true, label: 'PIN', mono: true, secret: true, fmt: 'd8', num: true, half: true },
      { k: 'zip', pair: true, label: 'Billing ZIP', half: true },
    ],
  },
  bank: {
    label: 'Bank account', plural: 'Bank accounts', short: 'Banks', noun: 'bank account', icon: 'bank',
    nameLabel: 'Name', namePh: 'e.g. Chase checking', notesPh: 'Branch, online banking PIN',
    fields: [
      { k: 'holder', label: 'Account holder' },
      { k: 'acctType', pair: true, label: 'Account type', choices: ['Checking', 'Savings', 'Brokerage', 'Other'], half: true },
      { k: 'routing', label: 'Routing number', mono: true, fmt: 'd9', num: true, half: true },
      { k: 'account', label: 'Account number', mono: true, mask: 'last4', fmt: 'd17', num: true },
      { k: 'swift', label: 'SWIFT or IBAN', mono: true, upper: true },
    ],
  },
  id: {
    label: 'ID document', plural: 'ID documents', short: 'IDs', noun: 'ID document', icon: 'idcard',
    nameLabel: 'Name', namePh: 'e.g. Passport', notesPh: 'Where the original is kept, renewal steps',
    fields: [
      { k: 'docType', pair: true, label: 'Document', choices: ['Passport', 'Driver’s license', 'National ID', 'Residence permit', 'Other'], half: true },
      { k: 'country', pair: true, label: 'Issuing country', half: true },
      { k: 'holder', label: 'Full name' },
      { k: 'number', label: 'Document number', mono: true, mask: 'tail4', upper: true },
      { k: 'issued', pair: true, label: 'Issued', input: 'date', half: true },
      { k: 'expires', pair: true, label: 'Expires', input: 'date', half: true },
      { k: 'dob', pair: true, label: 'Date of birth', input: 'date', half: true },
    ],
  },
  member: {
    label: 'Membership', plural: 'Memberships', short: 'Members', noun: 'membership', icon: 'member',
    nameLabel: 'Name', namePh: 'e.g. Blue Shield health', notesPh: 'What it covers, how to claim',
    fields: [
      { k: 'kind', pair: true, label: 'Kind', choices: ['Insurance', 'Health', 'Loyalty', 'Club', 'Other'], half: true },
      { k: 'provider', pair: true, label: 'Provider', half: true },
      { k: 'holder', label: 'Member name' },
      { k: 'number', label: 'Member or policy number', mono: true, upper: true },
      { k: 'group', pair: true, label: 'Group number', mono: true, upper: true, half: true },
      { k: 'expires', pair: true, label: 'Valid until', input: 'date', half: true },
      { k: 'phone', label: 'Provider phone', input: 'tel', ph: '+1 800 555 0100' },
    ],
  },
  api: {
    label: 'API credential', plural: 'API credentials', short: 'API keys', noun: 'API credential', icon: 'api',
    nameLabel: 'Service', namePh: 'e.g. Stripe', notesPh: 'Scopes, who issued it, when to rotate',
    fields: [
      { k: 'env', pair: true, label: 'Environment', choices: ['Production', 'Staging', 'Development', 'Test'], half: true },
      { k: 'prefix', pair: true, label: 'Variable prefix', mono: true, upper: true, half: true, ph: 'STRIPE',
        help: v => (v ? `Copies as ${envName(v)}_API_KEY=… and ${envName(v)}_SECRET=…` : '') },
      { k: 'key', label: 'API key', mono: true, secret: true },
      { k: 'secret', label: 'Secret', mono: true, secret: true },
      { k: 'endpoint', label: 'Base URL', mono: true, input: 'url', ph: 'https://api.example.com' },
    ],
  },
  phrase: {
    label: 'Recovery phrase', plural: 'Recovery phrases', short: 'Phrases', noun: 'recovery phrase', icon: 'phrase',
    nameLabel: 'Name', namePh: 'e.g. Hardware wallet', notesPh: 'Where the paper backup is kept',
    fields: [
      { k: 'wallet', label: 'Wallet or app' },
      { k: 'words', label: 'Words', mono: true, secret: true, multi: true, ph: 'Type or paste the words, separated by spaces',
        help: v => phraseHelp(phraseWordsOf(v)) },
      { k: 'passphrase', label: 'Extra passphrase', mono: true, secret: true, ph: 'Only if you set one (“25th word”)' },
    ],
  },
  server: {
    label: 'Server', plural: 'Servers', noun: 'server', icon: 'server',
    nameLabel: 'Name', namePh: 'e.g. Home NAS', notesPh: 'What runs here, how to restart it',
    fields: [
      { k: 'host', label: 'Host', mono: true, ph: 'example.com or 203.0.113.4' },
      { k: 'port', pair: true, label: 'Port', mono: true, fmt: 'd5', num: true, ph: '22', half: true },
      { k: 'protocol', pair: true, label: 'Protocol', choices: ['SSH', 'SFTP', 'RDP', 'Other'], half: true },
      { k: 'user', label: 'Username' },
      { k: 'pass', label: 'Password', mono: true, secret: true },
      { k: 'key', label: 'Private key', mono: true, secret: true, multi: true, ph: '-----BEGIN OPENSSH PRIVATE KEY-----' },
    ],
  },
  codes: {
    label: 'Recovery codes', plural: 'Recovery codes', short: 'Codes', noun: 'set of recovery codes', icon: 'codes',
    nameLabel: 'Name', namePh: 'e.g. GitHub', notesPh: 'When they were made, where else they’re kept',
    fields: [
      { k: 'account', label: 'For account', ph: 'The username or email they belong to' },
      { k: 'codes', label: 'Codes', mono: true, multi: true, ph: 'Paste them: one per line, or separated by spaces or commas' },
    ],
  },
  note: {
    label: 'Secure note', plural: 'Secure notes', short: 'Notes', noun: 'secure note', icon: 'note',
    nameLabel: 'Title', namePh: 'e.g. Wi-Fi and alarm codes', notesPh: 'Write anything you want kept private',
    fields: [],
  },
};

export const TYPE_ORDER: ItemType[] = ['login', 'card', 'bank', 'id', 'member', 'server', 'api', 'codes', 'phrase', 'note'];

export function typeOf(item: VaultItem): ItemType {
  return item.type && item.type in TYPES ? (item.type as ItemType) : 'login';
}

/** A type-specific field value ('' when missing). */
export function fieldValue(item: VaultItem, key: string): string {
  return item.fields?.[key] ?? '';
}

/** Items with the same type and name form one tile ("group") and share an icon and color. */
export function groupKey(item: VaultItem): string {
  return `${typeOf(item)}:${item.subject.trim().toLowerCase()}`;
}

export const digits = (value: string | undefined): string => (value ?? '').replace(/\D/g, '');
export const last4 = (value: string | undefined): string => digits(value).slice(-4);

export function cardBrand(number: string): string {
  const n = digits(number);
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'American Express';
  if (/^6(011|5)/.test(n)) return 'Discover';
  return '';
}

/** Input formatting as you type (card numbers in groups, MM/YY, digit limits). */
export const FORMATS: Record<FormatKey, (value: string) => string> = {
  card: value => {
    const d = digits(value).slice(0, 19);
    return /^3[47]/.test(d)
      ? [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean).join(' ')
      : d.replace(/(.{4})(?=.)/g, '$1 ');
  },
  exp: value => {
    const d = digits(value).slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  },
  date: value => {
    const d = digits(value).slice(0, 8);
    return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
  },
  ssn: value => {
    const d = digits(value).slice(0, 9);
    return [d.slice(0, 3), d.slice(3, 5), d.slice(5)].filter(Boolean).join('-');
  },
  d4: value => digits(value).slice(0, 4),
  d5: value => digits(value).slice(0, 5),
  d8: value => digits(value).slice(0, 8),
  d12: value => digits(value).slice(0, 12),
  d9: value => digits(value).slice(0, 9),
  d17: value => digits(value).slice(0, 17),
};

const DOTS = '\u2022\u2022\u2022\u2022';

/** "Apr 12, 1990" for yyyy-mm-dd values. */
export function formatDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateToIso(value || '') || '');
  if (!m) return value;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** One line that tells items apart: shown under a name and in accordion headers. */
export function summary(item: VaultItem): string {
  switch (typeOf(item)) {
    case 'card': {
      const brand = cardBrand(fieldValue(item, 'number'));
      const end = last4(fieldValue(item, 'number'));
      return [brand, end ? `${DOTS} ${end}` : ''].filter(Boolean).join(' ') || fieldValue(item, 'holder') || 'Payment card';
    }
    case 'bank': {
      const end = last4(fieldValue(item, 'account'));
      return [fieldValue(item, 'acctType'), end ? `${DOTS} ${end}` : ''].filter(Boolean).join(' ') || fieldValue(item, 'holder') || 'Bank account';
    }
    case 'id': {
      const end = fieldValue(item, 'number').slice(-4);
      return [fieldValue(item, 'docType'), end ? `${DOTS} ${end}` : ''].filter(Boolean).join(' ') || fieldValue(item, 'holder') || 'ID document';
    }
    case 'member': {
      const end = fieldValue(item, 'number').slice(-4);
      return [fieldValue(item, 'provider') || fieldValue(item, 'kind'), end ? `${DOTS} ${end}` : ''].filter(Boolean).join(' ') || 'Membership';
    }
    case 'api':
      return [fieldValue(item, 'env'), hostOfUrl(fieldValue(item, 'endpoint'))].filter(Boolean).join(' · ') || 'API credential';
    case 'phrase': {
      const n = phraseWords(item).length;
      return n ? `${n} words` : 'Recovery phrase';
    }
    case 'server': {
      const host = fieldValue(item, 'host');
      const user = fieldValue(item, 'user');
      return host ? (user ? `${user}@${host}` : host) : 'Server';
    }
    case 'codes': {
      const { total, left } = recoveryCodeCounts(item);
      return total ? `${left} of ${total} left` : 'Recovery codes';
    }
    case 'note':
      return 'Secure note';
    default:
      return item.user || 'No username';
  }
}

/** The card picture's number line. */
export function maskedCardNumber(item: VaultItem): string {
  const end = last4(fieldValue(item, 'number'));
  return end ? `${DOTS} ${DOTS} ${DOTS} ${end}` : DOTS;
}

/* ---------- recovery codes ---------- */

/** The codes in a "codes" item: one per line, or separated by commas, semicolons or (on one line) spaces. */
export function recoveryCodes(item: VaultItem): string[] {
  const text = fieldValue(item, 'codes').trim();
  if (!text) return [];
  const parts = /[\n,;]/.test(text) ? text.split(/[\n,;]+/) : text.split(/\s+/);
  return [...new Set(parts.map(c => c.trim()).filter(Boolean))];
}

/** Codes you've marked as used (kept in fields.used, one per line). */
export function usedRecoveryCodes(item: VaultItem): Set<string> {
  return new Set(fieldValue(item, 'used').split('\n').map(c => c.trim()).filter(Boolean));
}

export function recoveryCodeCounts(item: VaultItem): { total: number; left: number } {
  const codes = recoveryCodes(item);
  const used = usedRecoveryCodes(item);
  return { total: codes.length, left: codes.filter(c => !used.has(c)).length };
}

/** Recovery codes count as "running low" at this many or fewer. */
export const CODES_LOW = 2;

/* ---------- servers ---------- */

/** `ssh -p 2222 me@host`, or null when there's no host. Only for SSH and SFTP (or no protocol set). */
export function sshCommand(item: VaultItem): string | null {
  const host = fieldValue(item, 'host').trim();
  const protocol = fieldValue(item, 'protocol');
  if (!host || (protocol && protocol !== 'SSH' && protocol !== 'SFTP')) return null;
  const user = fieldValue(item, 'user').trim();
  const port = fieldValue(item, 'port').trim();
  const tool = protocol === 'SFTP' ? 'sftp' : 'ssh';
  const portFlag = port && port !== '22' ? (tool === 'sftp' ? ` -P ${port}` : ` -p ${port}`) : '';
  return `${tool}${portFlag} ${user ? `${user}@` : ''}${host}`;
}

/* ---------- recovery phrases ---------- */

/** Word counts wallets use (BIP-39: 12–24; Monero and some others use 25). */
const PHRASE_LENGTHS = [12, 15, 18, 21, 24, 25];

export function phraseWordsOf(text: string): string[] {
  return text.trim().split(/[\s,]+/).map(w => w.trim().toLowerCase()).filter(Boolean);
}

export function phraseWords(item: VaultItem): string[] {
  return phraseWordsOf(fieldValue(item, 'words'));
}

/** "24 words", or a gentle warning when the count is unusual. */
export function phraseHelp(words: string[]): string {
  if (!words.length) return 'Most wallets use 12 or 24 words. Order matters.';
  const count = `${words.length} ${words.length === 1 ? 'word' : 'words'}`;
  return PHRASE_LENGTHS.includes(words.length) ? count : `${count}. Recovery phrases usually have 12, 15, 18, 21 or 24 words; check none are missing.`;
}

export const isUsualPhraseLength = (n: number) => PHRASE_LENGTHS.includes(n);

/* ---------- API credentials ---------- */

/** "Stripe live" -> "STRIPE_LIVE": a name usable as an environment variable prefix. */
export function envName(text: string): string {
  const name = text.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return /^[0-9]/.test(name) ? `_${name}` : name || 'API';
}

/** The .env lines for an API credential (only for values it has). */
export function envLines(item: VaultItem): { name: string; value: string }[] {
  const prefix = envName(fieldValue(item, 'prefix') || item.subject);
  return [
    { name: `${prefix}_API_KEY`, value: fieldValue(item, 'key') },
    { name: `${prefix}_SECRET`, value: fieldValue(item, 'secret') },
    { name: `${prefix}_BASE_URL`, value: fieldValue(item, 'endpoint') },
  ].filter(l => l.value);
}

/** A value as it can sit in a .env file (quoted when it has spaces or special characters). */
export const envValue = (v: string) => (/^[A-Za-z0-9_./:@+-]*$/.test(v) ? v : `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);

function hostOfUrl(url: string): string {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
}

/** Whether a login's username is an email address (the details then say "Email"). */
export const looksLikeEmail = (value: string | undefined) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value ?? '').trim());

/** Custom fields that have something in them. */
export function filledCustomFields(item: VaultItem): CustomField[] {
  return (item.custom ?? []).filter(f => f.value.trim() || (f.kind === 'question' && (f.question ?? '').trim()));
}

/**
 * What makes two items the same for import and restore: type, name and every value. Ids, folders, archive state
 * and edit times don't count.
 */
export function itemIdentity(item: VaultItem): string {
  const custom = filledCustomFields(item).map(f => [f.label, f.value, !!f.hidden]);
  return JSON.stringify([groupKey(item), item.user ?? '', item.pass ?? '', item.notes ?? '', JSON.stringify(item.fields ?? {}), custom]);
}

/** Text the search box looks in (not secrets). */
export function searchText(item: VaultItem): string {
  return [
    item.subject, item.user, item.notes, fieldValue(item, 'holder'), fieldValue(item, 'acctType'),
    fieldValue(item, 'docType'), fieldValue(item, 'country'), fieldValue(item, 'host'), fieldValue(item, 'user'), fieldValue(item, 'account'),
    typeOf(item) === 'member' ? `${fieldValue(item, 'provider')} ${fieldValue(item, 'kind')}` : '',
    typeOf(item) === 'api' ? `${fieldValue(item, 'env')} ${fieldValue(item, 'endpoint')}` : '',
    fieldValue(item, 'wallet'),
    typeOf(item) === 'card' ? cardBrand(fieldValue(item, 'number')) : '',
    ...(item.custom ?? []).flatMap(f => {
      if (f.kind === 'question') return [f.label, f.question ?? ''];
      if (f.hidden || f.kind === 'totp' || f.kind === 'pin') return [f.label];
      return [f.label, f.value];
    }),
  ].join(' ').toLowerCase();
}
