# 1Key

1Key is a self-hosted, browser-based vault. Each deployment is configured for one verified Google account. Vault data is encrypted in the browser with AES-256-GCM and a master password before it is sent to Firestore.

## Self-hosting

### 1. Create a Firebase project

1. Create a Firebase project.
2. Enable Google under **Authentication > Sign-in method**.
3. Create a Firestore database in **Production mode**.
4. Register a web app under **Project settings > General > Your apps**.

### 2. Install

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install
```

### 3. Configure your deployment

Copy `.env.example` to `.env.local`, then fill in the Firebase web app values and set `VITE_ALLOWED_EMAIL` to the verified Google account that should have access.

`.env.local` is gitignored. Its values are built into the app, so they are visible to anyone who opens the site. These client settings, including the Firebase API key and allowed email, are not authorization secrets; Firestore rules enforce access.

### 4. Deploy Hosting and security rules together

Log in to Firebase once, then deploy from the repository root:

```bash
npx firebase-tools login
npm run deploy
```

This builds the app into `dist/`, generates a temporary Firestore rules file from `firestore.rules` with your `VITE_ALLOWED_EMAIL`, and deploys both Hosting and the matching rules to the project in `.env.local`. Temporary files are removed afterward. Use this command rather than deploying `firebase.json` directly so the app and rules cannot get out of sync. To validate the config without deploying, run `npm run deploy:check`.

The site will be available at `https://PROJECT_ID.web.app`. Check **Authentication > Settings > Authorized domains** and add the Hosting domain if Firebase has not added it automatically. After changing the config or app, run `npm run deploy` again.

Each self-hosted instance is restricted to the single verified email in its config. Other signed-in Google accounts cannot read or write its vault. Rules also bind the document path to the authenticated user ID, allow only the expected encrypted fields and version increments, and disallow deletes.

## Development

```bash
npm run dev        # Vite dev server with hot reload at http://localhost:5173
npm run typecheck  # TypeScript, strict mode
npm run lint       # ESLint
npm run build      # production build into dist/
npm run preview    # serve the production build from dist/ locally
```

Authentication and Firestore always use the project in `.env.local`, even locally. Add `localhost` and `127.0.0.1` under **Authentication > Settings > Authorized domains** for local sign-in.

### How the code is organised

- `src/main.tsx` starts the app; `src/App.tsx` picks the screen (loading, sign-in, unlock, vault).
- `src/lib/` is plain TypeScript with no React: encryption (`crypto.ts`), the vault and its saving, cache and migration (`vault/`), item types (`items.ts`), filtering and grouping (`filters.ts`), CSV (`csv.ts`), icon and colour helpers (`look.ts`, `iconCache.ts`), passwords (`password.ts`), and the notification and toast stores.
- `src/hooks/` holds the sign-in/unlock flow (`useSession.ts`), every change to the vault (`useVaultActions.ts`), and small UI hooks (dialogs, shortcuts, idle lock, swipe to close).
- `src/state/` holds the vault screen's shared UI state (current page, filters, selection, open sheet and dialog).
- `src/components/` is split into `common/` (icons, buttons, dialog shell), `screens/`, `vault/`, `details/`, `filters/` and `dialogs/`.
- `src/styles/` is the stylesheet in ordered files; later files deliberately override earlier ones, so keep the import order in `index.css`.

## First use

1. Open your deployed Hosting URL and sign in with the Google account configured as `VITE_ALLOWED_EMAIL`.
2. Create a master password. It encrypts the vault on this device and cannot be recovered if lost.
3. On a phone, use **Add to Home Screen** to install the site.

## Behavior

- Each save uploads the encrypted vault with a version number. The rules accept only version + 1, so a device with stale data cannot overwrite a newer vault.
- If two devices edit at the same time, the second save is rejected, the latest vault loads, and you repeat that edit.
- Syncing happens when you sign in or unlock; it is not live. Reload on the other device to see changes.
- **Session cache:** the encrypted vault (the same ciphertext Firestore stores) is kept in `sessionStorage` for the open tab, so locking, auto-lock and reloading go straight to the unlock screen without waiting on Firestore. Firestore is still checked in the background; newer data replaces the copy, and if the vault was recreated elsewhere the app locks. Nothing decrypted, no key and no password is ever cached. The copy disappears when the tab closes and is wiped on sign-out. Icon images are not copied anywhere: they’re shown straight away and the browser’s own HTTP cache serves repeat loads, so no list of the sites you use is stored outside the vault.
- Saving needs a connection. The vault auto-locks after a period of inactivity you choose in **Settings** (1, 5, 15 or 60 minutes; 5 by default). The choice is stored per device.
- **Settings** (in the sidebar, or the gear on phones) shows the signed-in account, lets you **change the master password**, and sets auto-lock. Changing the password checks the current one, then re-encrypts the whole vault with a new salt and key in one save; if that save fails nothing changes. Other devices lock and ask for the new password the next time they check Firestore.
- Copied passwords, card numbers, codes and hidden custom fields are wiped from the clipboard after 60 seconds, and when the vault locks. Browsers only allow this while the page has focus, so if 1Key is in the background the clipboard is cleared when you return. Usernames and other plain values aren't cleared.
- Dates are typed like a card's expiry: MM/DD/YYYY, formatted as you type and checked when you save (they're stored as YYYY-MM-DD, so exports and older items are unaffected).
- The type picker and the **Add a field** tags list the types and field kinds you use most first; the Filter panel orders its options by how often you turn them on (kept on this device, updated each time the panel opens).
- **Custom fields** can be added to any item: tap a tag under **Add a field** (laid out like the type picker). Plain text and hidden text are general-purpose; the other kinds exist because they change how a value is entered, shown or used:
  - **Two-factor code** (no longer offered as a tag; fields saved or imported with it still work): the item shows the live 6-digit code from its setup key, with a countdown.
  - **Website**: checked as a web address, shown as a link with an Open button.
  - **Security question**: the question is shown, the answer hidden.
  - **PIN**: digits only, number keypad, hidden.
  - **Expires** (MM/YY): watched by Expired / Expiring soon and Console notifications.
  - **Renews** (a date typed as MM/DD/YYYY, once, monthly or yearly): watched by **Renews soon** (30 days ahead) and Console notifications; repeating dates roll forward.
  - **Multi-line text**: an address or a list, shown with the full width. Each has a label and a value and can be hidden, which masks it like a password and clears it from the clipboard after copying. They are included in search (labels, and values that aren't hidden), CSV export and import (as a `custom_fields` column; Bitwarden-style `Label: value` lines also import), and encrypted backups.
- Multi-line notes show their Show and Copy buttons beside the label, so the text keeps the full width.
- Item types: logins, payment cards, bank accounts, **ID documents**, **memberships**, **servers**, **API credentials**, **recovery codes**, **recovery phrases** and secure notes. A type exists only where its details need a layout or behaviour that custom fields can't give:
  - **ID document** (passport, driver's license, national ID…): a drawn document face, issue and expiry dates, and a number shown as its last four characters. Its expiry feeds Expired / Expiring soon and Console notifications.
  - **Server**: host, port, protocol, username, password and a private key (masked even while editing), plus a **Connect** line with the ready-made `ssh` (or `sftp`) command to copy.
  - **Membership** (insurance, health, loyalty, club…): a drawn membership card, member or policy and group numbers, a valid-until date (feeds the expiry filters and Console), and the provider's phone with **Call** (opens your phone app) and Copy.
  - **API credential**: environment (Production, Staging, Development, Test, shown as a badge), API key and secret (hidden), base URL, and a **.env** preview with the values masked. Copy it to get ready-to-paste lines such as `STRIPE_API_KEY=…`; the variable prefix comes from the field of that name, or the service name.
  - **Recovery phrase** (crypto wallets): the words are entered masked, with a live word count that flags unusual lengths. In the details they're a numbered grid with every word hidden: tap a word to see just that one, or Show all. Copying is off (the words can't be selected or copied) unless you choose **Allow copying** for that view; copied words clear after 60 seconds. The words are never searched and the right-click menu offers no copy.
  - **Recovery codes**: paste the codes a site gives you; they're shown as a grid where you copy one and tick it off when used ("4 of 10 left"). Console warns when two or fewer are left.
  Card and account numbers show only their last four digits until revealed. Secret fields use native password masking. Items are grouped by type and name. Sections with nothing in them aren't shown in an item's details; a login whose username is an email address shows it as **Email**.
- **Filter** narrows any page (All items, Archived, Trash, a folder) by type, by folder, and by checks grouped as Dates (**Expired**, **Expiring soon** within 90 days, **Renews soon** within 30 days) and Details (no username, has notes, no icon, several items under one name). Expiry comes from a card's or ID document's expiry date, or from an **Expires** custom field on any item. Checks match all or any. Sort by name or most items. Each option shows how many tiles it would leave, the panel says how many items will show, and active filters appear as removable pills. On a folder page, **Archived** switches the folder to its archived items.
- The Add form suggests a strong password; accept it with Tab.
- Choose **Select** above the grid to select multiple items, then move them to a folder, archive, restore, or delete them. A page shows either active or archived items, never both, so the bar has a single **Archive** (or **Restore**) button. Esc leaves select mode.
- Folders appear in the sidebar (the Folders tab on phones). An item can be in one folder and still shows in All items. Archiving keeps an item in its folder; on a folder page choose **Filter > Show only > Archived** to see them (muted, like the Archived page) and restore them. **Settings** on a folder page lets you rename, merge multiple folders into a chosen destination, export, restore archived items, or delete the folder (items are kept). Deleting a folder asks for a second tap. Each item’s details show its folder; its **Settings** button moves it to a folder, archives or restores it, or deletes it. A folder exists while something is in it. Choosing **Archived** in a folder that has none shows “Nothing matches these filters”, like any other filter.
- Click outside a window to close it. A form you've started typing in stays open (use Esc, Cancel or ×), so a stray click can't throw away your changes.
- On desktop, right-click empty space (not a tile or a text field): on a folder's page it opens the folder's **Settings**; anywhere else it opens **Settings**.
- On desktop, **right-click** a tile (or focus it and press the Menu key or Shift+F10) for quick actions: Open, Edit, copy the username, password, card or account number, Icon and color, Move to folder, Archive or Restore, Select, and Move to Trash. With several items under one name, edit and copy act on the first (the primary, if one is set), shown beside the action. In the Trash the menu offers Restore and Delete forever (click it twice). Arrow keys move through the menu; Esc closes it. Phones and tablets keep the system's long-press.
- `/` jumps to search. Esc locks the vault (it closes the filter panel or leaves select mode first). There's no sign-out button: locking forgets the key, and only the configured Google account can open the vault anyway.
- **Console** (in the sidebar, or the terminal icon on phones) has three tabs, and its badge counts what's new:
  - **Notifications**: items that have expired or expire within 90 days (cards, and any item with an Expires field), and Trash items about to be removed. Tap one to open the item. These are worked out from your vault each time; only which ones you've seen is remembered on the device.
  - **Errors**: problems from Firebase, the browser console, the connection and icon links. Kept in memory for the session only.
  - **Activity**: what happened on this device (unlocks, including wrong-password attempts before one; master password and auto-lock changes; adds, edits, moves, archives, deletes and restores; imports, exports and backups). The last 50 entries are kept in this browser, encrypted with your vault key, so they can name items without exposing them.
- **Trash** (in the sidebar; on phones at the bottom of the Folders sheet): deleting an item moves it here. Open an item to restore it or delete it forever, use Select for several, or **Empty** the whole Trash. Each Trash tile has a chip counting down the days left (hours on the last day, in red). Items are deleted for good 7 days after you delete them (checked when you unlock, and hourly while unlocked). Trash items aren't included in exports or encrypted backups. **Delete all items** in Database removes the Trash too.
- **Encrypted backup** (Database > Encrypted backup) downloads a `.1key` file holding every item, encrypted with your master password exactly like Firestore stores it, so it is safe to keep anywhere. **Restore from a backup** asks for the master password the backup was made with (it keeps working after you change your password), shows what it would add, and adds only items that aren't already in the vault; nothing is replaced.
- Database tools support CSV import and export and deleting all items after confirmation. A 1Key export round-trips folders, archived state, primary items, icons and colors; items that share a name share one icon and color, and new items join an existing folder when the names match (ignoring case). Exported CSV files are not encrypted; delete them when finished. Deleting everything opens a separate confirmation dialog and requires typing a sentence. **Delete all items** opens its own settings page: export a backup, type the confirmation sentence (capitals and the final period don’t matter; Enter submits), then choose Delete everything.
- Icon URL and background color belong to a name, not a single item: set them with the image button at the top of an item's details, including archived items, and every item with that name (and type) shares them. New items with that name pick them up. The **No icon** filter and the filter counts work per tile for the same reason. Without an icon, a tile shows initials. Icons load from HTTPS URLs and stay in memory only.
- On phones the app is a fixed column with an opaque bottom bar; only the list scrolls, so items never slide under the bar or the browser's toolbar.

## Security notes

- Keep `.env.local` out of version control (it is gitignored). The repository provides `.env.example` for setup.
- Restrict the Firebase API key to your Hosting domain in Google Cloud Console.
- Set up a billing budget alert and keep an encrypted Firestore backup.
- This project has not been independently audited. For critical accounts, consider a mature password manager such as Bitwarden or KeePassXC.

## Project files

- `.env.example`: config template; copy it to `.env.local` and fill it in.
- `index.html`, `src/`: the React + TypeScript app (see **How the code is organised**).
- `public/`: files served as-is: the favicons, home-screen icons and `site.webmanifest`.
- `scripts/deploy.mjs`: generates the configured rules and deploys Hosting plus Firestore rules (`npm run deploy`).
- `scripts/lib/env.mjs`: reads and validates `.env.local` for the deploy script.
- `firestore.rules`: source rules template; the deploy script substitutes the configured email.
- `firebase.json`: Hosting configuration (serves `dist/`) and security headers.
- `vite.config.ts`, `tsconfig*.json`, `eslint.config.js`: build, type-checking and lint settings.
