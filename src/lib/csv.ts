import { digits, filledCustomFields, FORMATS, groupKey, itemIdentity, TYPE_ORDER, TYPES, typeOf, type CustomField, type CustomKind, type ItemType, type VaultItem } from './items';

const CUSTOM_KINDS: CustomKind[] = ['expiry', 'renews', 'totp', 'url', 'question', 'pin', 'multiline'];
import { normalizeHex, normalizeIconUrl } from './look';
import { byName } from './text';

/**
 * CSV import and export. A 1Key export round-trips folders, archived state, primary items, icons and colors.
 * Exports from Chrome, Bitwarden, 1Password and most managers import too (columns are matched by name).
 */

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}

/** Spreadsheet apps run cells that start with = + - @ as formulas, so those get a leading ' (removed on import). */
function toCell(value: unknown): string {
  let v = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}
const fromCell = (v: string) => (/^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);
const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Types whose values live in item.fields, and the extra field recovery codes keep (which ones are used). */
const FIELD_TYPES = TYPE_ORDER.filter(t => TYPES[t].fields.length);
const extraKeys = (t: ItemType) => (t === 'codes' ? ['used'] : []);
/** One CSV column per type-specific field: card_number, id_expires, server_host, codes_used… */
const FIELD_COLUMNS = FIELD_TYPES.flatMap(t => [...TYPES[t].fields.map(f => f.k), ...extraKeys(t)]
  .map(k => ({ type: t, key: k, column: `${t}_${k.toLowerCase()}` })));

const COLUMNS = [
  'type', 'name', 'username', 'password', 'notes', 'icon', 'color', 'folder', 'archived', 'primary', 'updated', 'custom_fields',
  ...FIELD_COLUMNS.map(c => c.column),
];

/** Header names we recognise for each value (lowercase, letters and digits only). */
const ALIASES: Record<string, string[]> = {
  type: ['type', 'kind', 'category', 'itemtype'],
  name: ['name', 'title', 'item', 'itemname', 'sitename', 'site', 'account'],
  username: ['username', 'user', 'login', 'loginusername', 'email', 'emailaddress', 'userid'],
  password: ['password', 'loginpassword', 'pass', 'pwd'],
  notes: ['notes', 'note', 'extra', 'comments', 'comment', 'description'],
  url: ['url', 'loginuri', 'website', 'uri', 'siteurl', 'web', 'href', 'loginurl'],
  icon: ['icon', 'iconurl'],
  color: ['color', 'colour', 'background'],
  folder: ['folder', 'group', 'collection', 'vault'],
  archived: ['archived', 'archive'],
  primary: ['primary', 'favorite', 'favourite'],
  updated: ['updated', 'modified', 'lastmodified', 'revisiondate', 'lastused'],
  custom: ['customfields', 'fields', 'customfield', 'extrafields'],
  'card.holder': ['cardholder', 'cardholdername', 'nameoncard', 'cardname'],
  'card.number': ['cardnumber', 'number', 'ccnumber'],
  'card.exp': ['cardexp', 'exp', 'expiry', 'expiration', 'expirydate', 'expirationdate'],
  'card.cvv': ['cardcvv', 'cvv', 'cvc', 'securitycode'],
  'card.pin': ['cardpin', 'pin'],
  'card.zip': ['cardzip', 'zip', 'billingzip', 'postalcode', 'zipcode'],
  'bank.holder': ['bankholder', 'accountholder', 'accountname'],
  'bank.acctType': ['bankaccttype', 'accounttype', 'banktype'],
  'bank.routing': ['bankrouting', 'routing', 'routingnumber', 'abarouting', 'sortcode'],
  'bank.account': ['bankaccount', 'accountnumber', 'bankaccountnumber'],
  'bank.swift': ['bankswift', 'swift', 'iban', 'bic', 'swiftcode'],
};
// every 1Key column (id_number, server_host, codes_used…) is recognised by its own name too
for (const c of FIELD_COLUMNS) {
  const key = `${c.type}.${c.key}`;
  ALIASES[key] = [...new Set([...(ALIASES[key] ?? []), normalizeHeader(c.column)])];
}

function typeFromText(value: string): ItemType {
  const v = normalizeHeader(value);
  if (/card|credit|debit|payment/.test(v)) return 'card';
  if (/bank/.test(v)) return 'bank';
  if (/passport|license|licence|identity|iddocument|^id$/.test(v)) return 'id';
  if (/seed|mnemonic|phrase|wallet|recovery|backupcode|codes/.test(v)) return 'codes';
  if (/member|insurance|loyalty|policy|health/.test(v)) return 'member';
  if (/note/.test(v)) return 'note';
  return 'login';
}

/** Card expiry in any common shape ("8/29", "2029-08", "0829") as MM/YY. */
function expiryFromText(value: string): string {
  const d = digits(value);
  if (!d) return '';
  let month: string | undefined;
  let year: string | undefined;
  const parts = value.split(/[/\-.\s]/).filter(Boolean);
  if (parts.length >= 2) {
    if (parts[0].length === 4) [year, month] = parts;
    else [month, year] = parts;
  } else if (d.length === 4 || d.length === 6) {
    month = d.slice(0, 2);
    year = d.slice(2);
  }
  if (!month || !year) return '';
  return `${String(Number(month)).padStart(2, '0')}/${year.slice(-2)}`;
}

const TRUE = /^(1|true|yes|y)$/i;

/**
 * Custom fields in a CSV cell: 1Key writes JSON; Bitwarden and others write "Label: value" lines.
 */
function customFromText(text: string): CustomField[] {
  if (!text.trim()) return [];
  try {
    const parsed = JSON.parse(text) as unknown;
    if (Array.isArray(parsed)) {
      return parsed
        .filter((f): f is { label?: unknown; value?: unknown; hidden?: unknown; kind?: unknown; question?: unknown; repeat?: unknown } => !!f && typeof f === 'object')
        .map(f => ({
          id: crypto.randomUUID(), label: String(f.label ?? ''), value: String(f.value ?? ''), hidden: f.hidden === true,
          ...(CUSTOM_KINDS.includes(f.kind as CustomKind) ? { kind: f.kind as CustomKind } : {}),
          ...(typeof f.question === 'string' ? { question: f.question } : {}),
          ...(f.repeat === 'monthly' || f.repeat === 'yearly' ? { repeat: f.repeat as CustomField['repeat'] } : {}),
        }))
        .filter(f => f.label || f.value);
    }
  } catch {
    /* not JSON: read lines */
  }
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const at = line.indexOf(':');
    return { id: crypto.randomUUID(), label: at > 0 ? line.slice(0, at).trim() : 'Field', value: at > 0 ? line.slice(at + 1).trim() : line };
  });
}

function customToText(item: VaultItem): string {
  const fields = filledCustomFields(item);
  return fields.length
    ? JSON.stringify(fields.map(f => ({
      label: f.label, value: f.value, ...(f.hidden ? { hidden: true } : {}), ...(f.kind ? { kind: f.kind } : {}),
      ...(f.question ? { question: f.question } : {}), ...(f.repeat ? { repeat: f.repeat } : {}),
    })))
    : '';
}

export interface CsvReadResult {
  items: VaultItem[];
  dupes: number;
  empty: number;
  error?: string;
}

/** Reads a CSV into new items, skipping ones the vault already has. */
export function readCsv(text: string, entries: VaultItem[], existingFolders: string[]): CsvReadResult {
  const rows = parseCsv(text);
  if (rows.length < 2) return { items: [], dupes: 0, empty: 0, error: 'That file has no rows to import.' };
  const head = rows[0].map(normalizeHeader);
  const index: Record<string, number> = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    const i = head.findIndex(h => names.includes(h));
    if (i >= 0) index[key] = i;
  }
  if (index.name == null && index.username == null && index.url == null && index.password == null) {
    return { items: [], dupes: 0, empty: 0, error: '1Key couldn’t find name, username or password columns in that file.' };
  }
  const known = new Set(entries.map(itemIdentity));
  const items: VaultItem[] = [];
  let dupes = 0;
  let empty = 0;

  for (const row of rows.slice(1)) {
    const get = (key: string) => (index[key] == null ? '' : fromCell((row[index[key]] ?? '').trim()));
    const hasCard = ['card.number', 'card.cvv'].some(k => get(k));
    const hasBank = ['bank.account', 'bank.routing'].some(k => get(k));
    let type: ItemType = index.type != null && get('type') ? typeFromText(get('type')) : hasCard ? 'card' : hasBank ? 'bank' : 'login';
    if (type === 'login' && !get('username') && !get('password') && get('notes') && !get('url')) type = 'note';

    const url = get('url');
    let host = '';
    try {
      host = url ? new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '') : '';
    } catch {
      /* not a URL: leave the name to the other columns */
    }
    const name = get('name') || host || get('username') || '';
    let notes = get('notes');
    if (url && !notes.includes(url)) notes = [notes, `Website: ${url}`].filter(Boolean).join('\n');

    const item: VaultItem = {
      id: crypto.randomUUID(), type, subject: name,
      icon: normalizeIconUrl(get('icon')) || '', color: normalizeHex(get('color')) || '', notes,
    };
    const updated = Date.parse(get('updated'));
    item.updated = Number.isFinite(updated) ? updated : Date.now();
    if (TRUE.test(get('archived'))) item.archived = true;
    if (get('folder')) {
      const folder = get('folder').replace(/\s+/g, ' ').slice(0, 40);
      item.folder = existingFolders.find(x => x.toLowerCase() === folder.toLowerCase()) ?? folder;
    }
    if (TRUE.test(get('primary'))) item.primary = true;
    const custom = customFromText(get('custom'));
    if (custom.length) item.custom = custom;
    if (type === 'login') {
      item.user = get('username');
      item.pass = get('password');
    } else if (FIELD_TYPES.includes(type)) {
      const fields: Record<string, string> = {};
      for (const k of extraKeys(type)) {
        const v = get(`${type}.${k}`);
        if (v) fields[k] = v;
      }
      for (const f of TYPES[type].fields) {
        let v = get(`${type}.${f.k}`);
        if (!v) continue;
        if (f.k === 'exp') v = expiryFromText(v);
        else if (f.fmt) v = FORMATS[f.fmt](v);
        else if (f.upper) v = v.toUpperCase();
        if (v) fields[f.k] = v;
      }
      // a seed / mnemonic / phrase file becomes recovery codes of the phrase kind
      if (type === 'codes' && !fields.codeKind) fields.codeKind = /seed|mnemonic|phrase|wallet/i.test(get('type')) ? 'Recovery phrase' : 'Backup codes';
      item.fields = fields;
    }
    const hasContent = [item.user, item.pass, item.notes, ...Object.values(item.fields ?? {}), ...custom.map(f => f.value)].some(Boolean);
    if (!hasContent && !name) { empty++; continue; }
    if (!item.subject) item.subject = type === 'login' ? 'Imported login' : TYPES[type].label;
    const key = itemIdentity(item);
    if (known.has(key)) { dupes++; continue; }
    known.add(key);
    items.push(item);
  }

  // Icon, color and primary belong to a name: imported items take the look their name already has, items sharing a
  // name in the file share the first look given, and each name keeps at most one primary.
  const looks = new Map<string, { icon: string; color: string }>();
  for (const e of [...entries, ...items]) {
    if ((e.icon || e.color) && !looks.has(groupKey(e))) looks.set(groupKey(e), { icon: e.icon ?? '', color: e.color ?? '' });
  }
  for (const item of items) {
    const look = looks.get(groupKey(item));
    item.icon = look?.icon ?? '';
    item.color = look?.color ?? '';
  }
  const hasPrimary = new Set(entries.filter(e => e.primary).map(groupKey));
  for (const item of items) {
    if (!item.primary) continue;
    if (hasPrimary.has(groupKey(item))) delete item.primary;
    else hasPrimary.add(groupKey(item));
  }
  return { items, dupes, empty };
}

/** The CSV text for a list of items: type, then name, archived last, so it reads well in a spreadsheet. */
export function buildCsv(list: VaultItem[]): string {
  const rows = [COLUMNS.join(',')];
  const sorted = [...list].sort((a, b) =>
    TYPE_ORDER.indexOf(typeOf(a)) - TYPE_ORDER.indexOf(typeOf(b)) || byName(a.subject, b.subject) || Number(!!a.archived) - Number(!!b.archived));
  for (const e of sorted) {
    const t = typeOf(e);
    const fields = e.fields ?? {};
    const record: Record<string, string> = {
      type: t, name: e.subject, username: e.user ?? '', password: e.pass ?? '', notes: e.notes ?? '',
      icon: e.icon ?? '', color: e.color ?? '', folder: e.folder ?? '',
      archived: e.archived ? 'true' : '', primary: e.primary ? 'true' : '',
      updated: e.updated ? new Date(e.updated).toISOString() : '',
      custom_fields: customToText(e),
    };
    for (const c of FIELD_COLUMNS) record[c.column] = t === c.type ? fields[c.key] ?? '' : '';
    rows.push(COLUMNS.map(c => toCell(record[c])).join(','));
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

/** Saves text as a file in the browser's downloads. */
export function downloadText(text: string, filename: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
