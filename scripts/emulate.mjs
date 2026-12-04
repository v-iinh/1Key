// Serves the production build (dist/) with the Firebase Hosting emulator, using the project in .env.local.
// For everyday development, `npm run dev` (Vite) is faster; this checks the real Hosting headers.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fail, readFirebaseSettings, root, runFirebase } from './lib/env.mjs';

const { projectId } = readFirebaseSettings({ requireAll: false });
if (!existsSync(path.join(root, 'dist', 'index.html'))) fail('Missing dist/. Run `npm run build` first.');

process.exitCode = await runFirebase(['emulators:start', '--only', 'hosting', '--project', projectId]);
