import type { CustomField, VaultItem } from '../items';
import { notify } from '../notices';

const IDENTITY_LABELS: Record<string, string> = {
  fullName: 'Full name', dob: 'Date of birth', ssn: 'Social Security number', passport: 'Passport number',
  license: 'Driver’s license', phone: 'Phone', email: 'Email', address: 'Address',
};

const field = (label: string, value: string | undefined, extra: Partial<CustomField> = {}): CustomField[] =>
  value ? [{ id: crypto.randomUUID(), label, value, ...extra }] : [];

/**
 * Item types that were removed open as the closest type that's left, with every value kept:
 * - identity → secure note, details written into the note
 * - server → login (username and password), host, port and protocol as fields, the private key as hidden text
 * - API credential → login, key and secret as hidden fields, base URL as a website, environment as text
 * - recovery phrase → recovery codes of the "Recovery phrase" kind
 * The conversion is saved the next time the vault is saved.
 */
function migrateItem(item: VaultItem): VaultItem | null {
  const type = item.type as string | undefined;
  const f = item.fields ?? {};
  const { fields: _fields, ...rest } = item;
  void _fields;
  switch (type) {
    case 'identity': {
      const lines = Object.entries(f).filter(([, v]) => v).map(([k, v]) => `${IDENTITY_LABELS[k] ?? k}: ${v}`);
      return { ...rest, type: 'note', notes: [lines.join('\n'), item.notes].filter(Boolean).join('\n\n') };
    }
    case 'server':
      return {
        ...rest, type: 'login', user: f.user ?? '', pass: f.pass ?? '',
        custom: [
          ...field('Host', f.host), ...field('Port', f.port), ...field('Protocol', f.protocol),
          ...field('Private key', f.key, { kind: 'multiline', hidden: true }), ...(item.custom ?? []),
        ],
      };
    case 'api':
      return {
        ...rest, type: 'login', user: '', pass: '',
        custom: [
          ...field('Environment', f.env), ...field('API key', f.key, { hidden: true }), ...field('Secret', f.secret, { hidden: true }),
          ...field('Base URL', f.endpoint, { kind: 'url' }), ...field('Variable prefix', f.prefix), ...(item.custom ?? []),
        ],
      };
    case 'phrase':
      return {
        ...rest, type: 'codes',
        fields: Object.fromEntries(Object.entries({ codeKind: 'Recovery phrase', account: f.wallet, codes: f.words, passphrase: f.passphrase }).filter(([, v]) => v)) as Record<string, string>,
      };
    default:
      return null;
  }
}

export function migrateItems(list: VaultItem[]): VaultItem[] {
  const converted: Record<string, number> = {};
  const items = list.map(item => {
    const next = migrateItem(item);
    if (!next) return item;
    converted[item.type as string] = (converted[item.type as string] ?? 0) + 1;
    return next;
  });
  const names: Record<string, [string, string, string]> = {
    identity: ['identity', 'identities', 'Secure notes'], server: ['server', 'servers', 'Logins'],
    api: ['API credential', 'API credentials', 'Logins'], phrase: ['recovery phrase', 'recovery phrases', 'Recovery codes'],
  };
  for (const [type, n] of Object.entries(converted)) {
    const [one, many, to] = names[type];
    setTimeout(() => notify('info', `${n === 1 ? one[0].toUpperCase() + one.slice(1) : many[0].toUpperCase() + many.slice(1)} moved to ${to}`,
      `${n} ${n === 1 ? `${one} was` : `${many} were`} converted. Every value was kept.`), 0);
  }
  return items;
}
