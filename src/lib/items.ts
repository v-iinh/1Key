import type { IconName } from '../components/common/icons';

/**
 * The vault's item model. Every item has a type; items saved before types existed count as logins.
 * Logins keep user/pass on the item itself; every other type keeps its values in `fields`.
 */
export type ItemType = 'login' | 'card' | 'bank' | 'note';

/** An extra labelled value you add to any item (a security question, a PIN, a recovery email…). */
export interface CustomField {
  id: string;
  label: string;
  value: string;
  /** shown as dots until revealed, and wiped from the clipboard after copying */
  hidden?: boolean;
  /** "expiry": an MM/YY date that the Expired / Expiring soon filters and notifications use */
  kind?: 'expiry';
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

/** A custom field holding an expiry date: added as "Expires", or imported with a label like "Expiry". */
export function isExpiryField(field: CustomField): boolean {
  return field.kind === 'expiry' || (/^(expires?|expiry|expiration|expiration date|valid until)$/i.test(field.label.trim()) && !!endOfMonth(field.value));
}

/** The earliest expiry date on an item: a card's Expires field, or an "Expires" custom field. */
export function itemExpiry(item: VaultItem): Date | null {
  const dates = [
    typeOf(item) === 'card' ? endOfMonth(item.fields?.exp ?? '') : null,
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

export type FormatKey = 'card' | 'exp' | 'ssn' | 'd4' | 'd8' | 'd9' | 'd17';
export type MaskKey = 'last4' | 'ssn';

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
  input?: 'text' | 'date';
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
  note: {
    label: 'Secure note', plural: 'Secure notes', short: 'Notes', noun: 'secure note', icon: 'note',
    nameLabel: 'Title', namePh: 'e.g. Wi-Fi and alarm codes', notesPh: 'Write anything you want kept private',
    fields: [],
  },
};

export const TYPE_ORDER: ItemType[] = ['login', 'card', 'bank', 'note'];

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
  ssn: value => {
    const d = digits(value).slice(0, 9);
    return [d.slice(0, 3), d.slice(3, 5), d.slice(5)].filter(Boolean).join('-');
  },
  d4: value => digits(value).slice(0, 4),
  d8: value => digits(value).slice(0, 8),
  d9: value => digits(value).slice(0, 9),
  d17: value => digits(value).slice(0, 17),
};

const DOTS = '\u2022\u2022\u2022\u2022';

/** "April 12, 1990" for yyyy-mm-dd values. */
export function formatDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!m) return value;
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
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

/** Custom fields that have something in them. */
export function filledCustomFields(item: VaultItem): CustomField[] {
  return (item.custom ?? []).filter(f => f.label.trim() || f.value.trim());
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
    typeOf(item) === 'card' ? cardBrand(fieldValue(item, 'number')) : '',
    ...(item.custom ?? []).flatMap(f => (f.hidden ? [f.label] : [f.label, f.value])),
  ].join(' ').toLowerCase();
}
