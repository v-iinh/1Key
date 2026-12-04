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
- **Session cache:** the encrypted vault (the same ciphertext Firestore stores) is kept in `sessionStorage` for the open tab, so locking, auto-lock and reloading go straight to the unlock screen without waiting on Firestore. Firestore is still checked in the background; newer data replaces the copy, and if the vault was recreated elsewhere the app locks. Nothing decrypted, no key and no password is ever cached. The copy disappears when the tab closes and is wiped on sign-out. Icon images are not copied anywhere: they’re shown straight away and the browser’s own HTTP cache serves repeat loads, so no list of the sites you use is stored outside the vault.
- Saving needs a connection. The vault auto-locks after five minutes of inactivity.
- Item types include logins, payment cards, bank accounts, and secure notes. Card and account numbers show only their last four digits until revealed. Secret fields use native password masking. Items are grouped by type and name.
- **Filter** narrows any page (All items, Archived, a folder) by type, by folder, and by checks grouped as Security (reused or weak password, no password, card expired or expiring within 90 days) and Details (no username, has notes, no icon, several items under one name). Checks match all or any. Sort by name or most items. Each option shows how many tiles it would leave, the panel says how many items will show, and active filters appear as removable pills. On a folder page, **Archived** switches the folder to its archived items.
- The Add form suggests a strong password; accept it with Tab.
- Choose **Select** above the grid to select multiple items, then move them to a folder, archive, restore, or delete them. A page shows either active or archived items, never both, so the bar has a single **Archive** (or **Restore**) button. Esc leaves select mode.
- Folders appear in the sidebar (the Folders tab on phones). An item can be in one folder and still shows in All items. Archiving keeps an item in its folder; on a folder page choose **Filter > Show only > Archived** to see them (muted, like the Archived page) and restore them. **Settings** on a folder page lets you rename, merge multiple folders into a chosen destination, export, restore archived items, or delete the folder (items are kept). Deleting a folder asks for a second tap. Each item’s details show its folder; its **Settings** button moves it to a folder, archives or restores it, or deletes it. A folder exists while something is in it. Choosing **Archived** in a folder that has none shows “Nothing matches these filters”, like any other filter.
- `/` jumps to search. Esc locks the vault; pressing Esc twice signs out.
- Firebase, browser, connection, and failed-icon errors are listed under Notifications. Notifications are kept in memory and clear when the page reloads.
- Database tools support CSV import and export and deleting all items after confirmation. A 1Key export round-trips folders, archived state, primary items, icons and colors; items that share a name share one icon and color, and new items join an existing folder when the names match (ignoring case). Exported CSV files are not encrypted; delete them when finished. Deleting everything opens a separate confirmation dialog and requires typing a sentence. **Delete all items** opens its own settings page: export a backup, type the confirmation sentence (capitals and the final period don’t matter; Enter submits), then choose Delete everything.
- Icon URL and background color belong to a name, not a single item: set them with the image button at the top of an item's details, including archived items, and every item with that name (and type) shares them. New items with that name pick them up. The **No icon** filter and the filter counts work per tile for the same reason. Without an icon, a tile shows initials. Icons load from HTTPS URLs and stay in memory only.
- On phones the app is a fixed column with an opaque bottom bar; only the list scrolls, so items never slide under the bar or the browser's toolbar.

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
- `public/favicon.svg`, `public/favicon.ico`: the 1Key mark for browser tabs (SVG, with a 16/32/48px ICO fallback).
- `public/apple-touch-icon.png`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`, `public/site.webmanifest`: home-screen icons and app manifest, so 1Key can be added to a phone’s home screen and opens full screen.
