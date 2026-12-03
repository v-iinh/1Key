import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, 'public/firebase-config.js');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(configPath)) {
  fail('Missing public/firebase-config.js. Copy public/firebase-config.example.js and fill in your Firebase settings.');
}

const source = readFileSync(configPath, 'utf8');
const projectId = /\bprojectId\s*:\s*(['"])([^'"\r\n]+)\1/.exec(source)?.[2];

if (!projectId || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId)) {
  fail('public/firebase-config.js must contain a valid Firebase projectId.');
}

const command = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(command, [
  '--yes', 'firebase-tools', 'emulators:start',
  '--only', 'hosting',
  '--project', projectId
], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });

if (result.error) {
  console.error(`Could not start Firebase CLI: ${result.error.message}`);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
