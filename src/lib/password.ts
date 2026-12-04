/** Character sets for generated passwords (look-alike characters such as l/1/O/0 are left out). */
const SETS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*-_=+?'];

/** An unbiased random integer in [0, max). */
function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limit);
  return buffer[0] % max;
}

/** A random password that uses every character set at least once. */
export function generatePassword(length = 20, symbols = true): string {
  const sets = symbols ? SETS : SETS.slice(0, 3);
  const pool = sets.join('');
  for (;;) {
    let password = '';
    for (let i = 0; i < length; i++) password += pool[randomInt(pool.length)];
    if (sets.every(set => [...set].some(c => password.includes(c)))) return password;
  }
}

/** How many kinds of characters a password uses (lowercase, uppercase, digits, symbols). */
export function characterKinds(password: string): number {
  return [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(password)).length;
}

/** The weak-password check used by the filter. */
export function isWeakPassword(password: string): boolean {
  return password.length < 10 || (characterKinds(password) < 3 && password.length < 16);
}

export type Strength = 0 | 1 | 2 | 3 | 4;
export const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'] as const;

/** Master password strength for the create-vault meter (0 = empty). */
export function passwordStrength(password: string): Strength {
  if (!password) return 0;
  let score = Number(password.length >= 8) + Number(password.length >= 12) + Number(password.length >= 16) + Number(characterKinds(password) >= 3);
  if (/^(.)\1+$/.test(password) || /^(password|123456|qwerty)/i.test(password)) score = 1;
  return Math.max(1, Math.min(4, score)) as Strength;
}
