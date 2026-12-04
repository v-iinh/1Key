// Deploys Hosting (dist/) and Firestore rules together, so the app and its rules never drift apart.
// The rules template's "__ALLOWED_EMAIL__" placeholder is filled from .env.local in a temporary copy.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fail, readFirebaseSettings, root, runFirebase } from './lib/env.mjs';

const { projectId, allowedEmail } = readFirebaseSettings();

const rulesPath = path.join(root, 'firestore.rules');
const firebasePath = path.join(root, 'firebase.json');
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
if (!existsSync(path.join(root, 'dist', 'index.html'))) fail('Missing dist/. Run `npm run build` first.');

const firebaseConfig = JSON.parse(readFileSync(firebasePath, 'utf8'));
const suffix = randomUUID();
const generatedRulesName = `.firestore-rules-${suffix}.tmp`;
const generatedConfigName = `.firebase-deploy-${suffix}.json`;
const generatedRulesPath = path.join(root, generatedRulesName);
const generatedConfigPath = path.join(root, generatedConfigName);
const deployConfig = { ...firebaseConfig, firestore: { ...firebaseConfig.firestore, rules: generatedRulesName } };

try {
  writeFileSync(generatedRulesPath, generatedRules);
  writeFileSync(generatedConfigPath, JSON.stringify(deployConfig, null, 2));
  process.exitCode = await runFirebase([
    'deploy', '--project', projectId, '--config', generatedConfigName, '--only', 'hosting,firestore:rules',
  ]);
} finally {
  rmSync(generatedRulesPath, { force: true });
  rmSync(generatedConfigPath, { force: true });
}
