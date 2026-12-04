import type { VaultItem } from '../items';
import { notify } from '../notices';

const IDENTITY_LABELS: Record<string, string> = {
  fullName: 'Full name', dob: 'Date of birth', ssn: 'Social Security number', passport: 'Passport number',
  license: 'Driver’s license', phone: 'Phone', email: 'Email', address: 'Address',
};

/**
 * The Identity type was removed. Old identities open as secure notes with their details written into the note,
 * so nothing is lost; the conversion is saved the next time the vault is saved.
 */
export function migrateItems(list: VaultItem[]): VaultItem[] {
  let converted = 0;
  const items = list.map(item => {
    if (item.type !== 'identity') return item;
    converted++;
    const lines = Object.entries(item.fields ?? {}).filter(([, v]) => v).map(([k, v]) => `${IDENTITY_LABELS[k] ?? k}: ${v}`);
    const { fields: _identityFields, ...rest } = item;
    void _identityFields;
    return { ...rest, type: 'note' as const, notes: [lines.join('\n'), item.notes].filter(Boolean).join('\n\n') };
  });
  if (converted) {
    setTimeout(() => notify('info', 'Identities moved to Secure notes',
      `${converted}${converted === 1 ? ' identity was' : ' identities were'} converted. Their details are in the note text.`), 0);
  }
  return items;
}
