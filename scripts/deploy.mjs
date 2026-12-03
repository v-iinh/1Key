import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, 'public/firebase-config.js');
const rulesPath = path.join(root, 'firestore.rules');
const firebasePath = path.join(root, 'firebase.json');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(configPath)) {
  fail('Missing public/firebase-config.js. Copy public/firebase-config.example.js and fill in your Firebase settings.');
}

const source = readFileSync(configPath, 'utf8');
const stringValue = name => {
  const match = new RegExp(`\\b${name}\\s*:\\s*(['"])([^'"\\r\\n]+)\\1`).exec(source);
  return match?.[2];
};
const projectId = stringValue('projectId');
const authDomain = stringValue('authDomain');
const apiKey = stringValue('apiKey');
const appId = stringValue('appId');
const emailMatch = /\ballowedEmail\s*=\s*(['"])([^'"\r\n]+)\1/.exec(source);
const allowedEmail = emailMatch?.[2]?.trim().toLowerCase();

if (!projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) {
  fail('public/firebase-config.js must contain a valid Firebase projectId.');
}
if ([authDomain, apiKey, appId].some(value => !value || /^(PASTE_|YOUR_)/i.test(value))) {
  fail('Replace all Firebase placeholders in public/firebase-config.js before deploying.');
}
if (!allowedEmail || !/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(allowedEmail)) {
  fail('public/firebase-config.js must contain a valid allowedEmail.');
}

const template = readFileSync(rulesPath, 'utf8');
const token = '"__ALLOWED_EMAIL__"';
if (template.split(token).length !== 2) {
  fail('firestore.rules must contain exactly one "__ALLOWED_EMAIL__" placeholder.');
}
const generatedRules = template.replace(token, JSON.stringify(allowedEmail));

if (process.argv.includes('--dry-run')) {
  console.log(`Config validated for Firebase project ${projectId}. No deployment performed.`);
  process.exit(0);
}

const firebaseConfig = JSON.parse(readFileSync(firebasePath, 'utf8'));
const suffix = randomUUID();
const generatedRulesName = `.firestore-rules-${suffix}.tmp`;
const generatedConfigName = `.firebase-deploy-${suffix}.json`;
const generatedRulesPath = path.join(root, generatedRulesName);
const generatedConfigPath = path.join(root, generatedConfigName);
const deployConfig = {
  ...firebaseConfig,
  firestore: { ...firebaseConfig.firestore, rules: generatedRulesName }
};

try {
  writeFileSync(generatedRulesPath, generatedRules);
  writeFileSync(generatedConfigPath, JSON.stringify(deployConfig, null, 2));
  const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const result = spawnSync(command, [
    '--yes', 'firebase-tools', 'deploy',
    '--project', projectId,
    '--config', generatedConfigName,
    '--only', 'hosting,firestore:rules'
  ], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });

  if (result.error) {
    console.error(`Could not start Firebase CLI: ${result.error.message}`);
    process.exitCode = 1;
  } else {
    process.exitCode = result.status ?? 1;
  }
} finally {
  rmSync(generatedRulesPath, { force: true });
  rmSync(generatedConfigPath, { force: true });
}
