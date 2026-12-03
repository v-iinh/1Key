# 1Key

1Key is a self-hosted, browser-based vault. Each deployment is configured for one verified Google account. Vault data is encrypted in the browser with AES-256-GCM and a master password before it is sent to Firestore.

## Self-hosting

### 1. Create a Firebase project

1. Create a Firebase project.
2. Enable Google under **Authentication > Sign-in method**.
3. Create a Firestore database in **Production mode**.
4. Register a web app under **Project settings > General > Your apps**.

### 2. Configure your deployment

Copy `public/firebase-config.example.js` to `public/firebase-config.js`, then fill in the Firebase web app values and set `allowedEmail` to the verified Google account that should have access.

`public/firebase-config.js` is gitignored but is included in your Hosting upload. These client settings, including the Firebase API key and allowed email, are not authorization secrets; Firestore rules enforce access.

### 3. Deploy Hosting and security rules together

Log in to Firebase once, then run the deployment script from the repository root:

```bash
npx firebase-tools login
node scripts/deploy.mjs
```

The script reads `projectId` and `allowedEmail` from `public/firebase-config.js`, generates a temporary Firestore rules file from `firestore.rules`, and deploys both Hosting and the matching rules to that project. Temporary files are removed afterward. Use this script rather than deploying `firebase.json` directly so the app and rules cannot get out of sync. To validate the config without deploying, run `node scripts/deploy.mjs --dry-run`.

The site will be available at `https://PROJECT_ID.web.app`. Check **Authentication > Settings > Authorized domains** and add the Hosting domain if Firebase has not added it automatically. After changing the config or app, run the same deploy script again.

Each self-hosted instance is restricted to the single verified email in its config. Other signed-in Google accounts cannot read or write its vault. Rules also bind the document path to the authenticated user ID, allow only the expected encrypted fields and version increments, and disallow deletes.

## Local preview

```bash
node scripts/dev.mjs
```

The script reads `projectId` from `public/firebase-config.js` and starts the Hosting emulator for that project. Open `http://127.0.0.1:5000`. Hosting is local, but authentication and Firestore still use the configured Firebase project. Add `localhost` and `127.0.0.1` under **Authentication > Settings > Authorized domains** for local sign-in.

## First use

1. Open your deployed Hosting URL and sign in with the Google account configured as `allowedEmail`.
2. Create a master password. It encrypts the vault on this device and cannot be recovered if lost.
3. On a phone, use **Add to Home Screen** to install the site.

## Behavior

- Each save uploads the encrypted vault with a version number. The rules accept only version + 1, so a device with stale data cannot overwrite a newer vault.
- If two devices edit at the same time, the second save is rejected, the latest vault loads, and you repeat that edit.
- Syncing happens when you sign in or unlock; it is not live. Reload on the other device to see changes.
- Saving needs a connection. The vault auto-locks after five minutes of inactivity.
- Item types include logins, payment cards, bank accounts, and secure notes. Card and account numbers show only their last four digits until revealed. Secret fields use native password masking. Items are grouped by type and name.
- On mobile, use **Filter** to narrow the item list by type and other criteria. Active filters show as removable pills under the title.
- The password generator is available from the Generator tab on phones. On desktop, the Add form suggests a password that you accept with Tab.
- Choose **Select** above the grid to select multiple items, then archive, restore, or delete them. Esc leaves select mode.
- `/` jumps to search. Esc locks the vault; pressing Esc twice signs out.
- Firebase, browser, connection, and failed-icon errors are listed under Notifications. Notifications are kept in memory and clear when the page reloads.
- Database tools support CSV import and export and deleting all items after confirmation. Exported CSV files are not encrypted; delete them when finished.
- Each item can have an optional icon URL and background color. If no image is set, the item uses a name-based monogram. Icons load from HTTPS URLs and remain in memory only.

## Security notes

- Keep `public/firebase-config.js` out of version control. The repository provides `public/firebase-config.example.js` for setup.
- Restrict the Firebase API key to your Hosting domain in Google Cloud Console.
- Set up a billing budget alert and keep an encrypted Firestore backup.
- This project has not been independently audited. For critical accounts, consider a mature password manager such as Bitwarden or KeePassXC.

## Project files

- `public/firebase-config.example.js`: safe config template to copy and fill in locally.
- `public/firebase-config.js`: per-instance Firebase config and allowed email; gitignored.
- `scripts/dev.mjs`: starts the local Hosting emulator using the configured project.
- `scripts/deploy.mjs`: generates the configured rules and deploys Hosting plus Firestore rules.
- `firestore.rules`: source rules template; the deploy script substitutes the configured email.
- `firebase.json`: Hosting configuration and security headers.
