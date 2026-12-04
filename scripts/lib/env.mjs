import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Minimal .env reader: KEY=value lines, optional quotes, # comments. Later files win, like Vite. */
function parseEnvFile(file) {
  const values = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || line.trimStart().startsWith('#')) continue;
    values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

/** Reads the same files Vite uses for a production build. */
export function loadEnv() {
  const files = ['.env', '.env.local', '.env.production', '.env.production.local']
    .map(name => path.join(root, name))
    .filter(existsSync);
  if (!files.some(file => file.endsWith('.local'))) {
    fail('Missing .env.local. Copy .env.example to .env.local and fill in your Firebase settings.');
  }
  return Object.assign({}, ...files.map(parseEnvFile), process.env);
}

const isPlaceholder = value => !value || /^(PASTE_|YOUR_)/i.test(value);

/** Validates the Firebase settings and returns them in a friendly shape. */
export function readFirebaseSettings({ requireAll = true } = {}) {
  const env = loadEnv();
  const settings = {
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    apiKey: env.VITE_FIREBASE_API_KEY,
    appId: env.VITE_FIREBASE_APP_ID,
    allowedEmail: env.VITE_ALLOWED_EMAIL?.trim().toLowerCase(),
  };
  if (!settings.projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(settings.projectId)) {
    fail('.env.local must set a valid VITE_FIREBASE_PROJECT_ID.');
  }
  if (requireAll && [settings.authDomain, settings.apiKey, settings.appId].some(isPlaceholder)) {
    fail('Replace every Firebase placeholder in .env.local before deploying.');
  }
  const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;
  if (requireAll && (!settings.allowedEmail || !emailPattern.test(settings.allowedEmail))) {
    fail('.env.local must set a valid VITE_ALLOWED_EMAIL.');
  }
  return settings;
}

/** Runs the Firebase CLI through npx and returns its exit code. */
export async function runFirebase(args) {
  const { spawnSync } = await import('node:child_process');
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(command, ['--yes', 'firebase-tools', ...args], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) {
    console.error(`Could not start Firebase CLI: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}
