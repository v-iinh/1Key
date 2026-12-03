# 1Key on Firebase: setup (Google sign-in)

Your accounts are encrypted in the browser with your master password (AES-256-GCM, PBKDF2 with 600,000 rounds).
Firebase only ever stores the encrypted blob. Two things protect it:
1. **Google sign-in** (officiallyvt@gmail.com only): decides who can fetch the encrypted blob. The Firestore rules refuse every other account.
2. **Master password**: decrypts it. It never leaves your device. **If you forget it, the data is unrecoverable.**

Turn on two-step verification or a passkey for that Google account. It is now the front door.

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com, choose **Add project**, and turn Google Analytics off.
2. **Build > Authentication > Get started > Sign-in method > Google > Enable.** Pick a support email (officiallyvt@gmail.com) and save. Do not enable any other provider.
3. **Build > Firestore Database > Create database.** Choose a region near you and **Production mode**.
4. **Project settings (gear) > General > Your apps > Web (</>).** Register an app (skip Hosting here) and copy the config values.

## 2. Add your config
Open `public/firebase-config.js` and replace the `PASTE_...` values. `allowedEmail` is already set.

## 3. Deploy
From the project directory, log in and deploy to Firebase Hosting:
```bash
cd /Users/vinh/Downloads/kf
npx firebase-tools login
npx firebase-tools deploy --project keeper-61e22 --only firestore:rules,hosting
```
After deployment, your site will be available at:
- **https://keeper-61e22.web.app**
- **https://keeper-61e22.firebaseapp.com**

The `--project keeper-61e22` option avoids needing a local `.firebaserc` file. You
can omit it after running `npx firebase-tools use --add` and selecting this project.

After changing files under `public/`, repeat this command to publish the update:
```bash
cd /Users/vinh/Downloads/kf
npx firebase-tools deploy --project keeper-61e22 --only hosting
```
If you also changed `firestore.rules`, deploy both Hosting and the rules:
```bash
npx firebase-tools deploy --project keeper-61e22 --only firestore:rules,hosting
```

## 6. Use a custom domain
The Firebase project ID (`keeper-61e22`) cannot be renamed. To use a better
address, buy a domain from a registrar, then connect it in Firebase Console:
1. Open **Hosting** for this project and click **Add custom domain**.
2. Enter your domain, such as `keeper.example.com`, and continue.
3. Add the DNS records Firebase gives you at your domain registrar.
4. Wait for DNS verification. Firebase provisions the HTTPS certificate automatically.
5. In **Authentication > Settings > Authorized domains**, add the custom domain
   without `https://` (for example, `keeper.example.com`).

The existing `keeper-61e22.web.app` and `keeper-61e22.firebaseapp.com` addresses
will continue to work. Deployments remain the same:
```bash
npx firebase-tools deploy --project keeper-61e22 --only hosting
```

For a global installation instead:
```bash
npm install -g firebase-tools
firebase login
firebase use --add          # choose your project
firebase deploy --only firestore:rules,hosting
```
If the global install fails with `EACCES` or `permission denied` on macOS, configure a
user-owned npm directory once, then retry:
```bash
mkdir -p ~/.npm-global
npm config set prefix ~/.npm-global
echo 'export PATH="$HOME/.npm-global/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
npm install -g firebase-tools
firebase --version
```
As a one-off alternative, run the CLI without installing it globally:
```bash
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules,hosting
```
If Hosting is not set up yet, run `firebase init hosting` once, answer **No** to overwriting files, and keep `public` as the folder.

## 4. Open it locally
From the project directory, start the Firebase Hosting emulator:
```bash
npx firebase-tools emulators:start --only hosting
```
Then open **http://127.0.0.1:5000** in your browser. Leave the command running while
you use the app and press `Ctrl+C` to stop it.

This serves the files locally, but Google sign-in and Firestore still use your
configured Firebase project. Before signing in locally, open Firebase Console >
Authentication > Settings > Authorized domains and add both `localhost` and
`127.0.0.1`. Add whichever hostname appears in the local URL.

## 5. First use
1. Open **https://PROJECT_ID.firebaseapp.com** (use this address, not the .web.app one, so Google sign-in works reliably on phones).
2. Tap **Continue with Google** and choose officiallyvt@gmail.com.
3. Create your master password (12+ characters).
4. On your phone, open the same address and choose **Add to Home Screen**. Each visit after the first asks only for the master password.

## 6. Lock it down (recommended)
- **Restrict the API key:** Google Cloud Console > APIs & Services > Credentials > the Browser key > Application restrictions > **Websites**. Add `https://PROJECT_ID.firebaseapp.com/*` and `https://PROJECT_ID.web.app/*`.
- **Budget alert:** Google Cloud Console > Billing > Budgets. Set a small alert.
- **Backups:** the vault is one document at `users/<uid>/vault/main`. Use Firestore export to keep a copy of the encrypted data, and store your master password somewhere safe offline.

## Behavior
- Each save uploads the new encrypted vault with a version number. The rules accept only version + 1, so a device with stale data cannot overwrite a newer vault.
- If two devices edit at the same time, the second save is rejected, the latest vault loads, and you repeat that edit.
- Syncing happens when you sign in or unlock (it is not live). Reload on the other device to see changes.
- Saving needs a connection. The vault auto-locks after 5 minutes of inactivity.
- **Item types:** logins, payment cards (name on card, number, expiry, security code, PIN, billing ZIP), bank accounts (holder, type, routing, account number, SWIFT or IBAN) and secure notes. Pick the type at the top of the Add form; it can't be changed after saving. Card and account numbers show only their last four digits until you choose Show. Every hidden value is drawn as a password field, so the dots look the same as when you type a password. Items are grouped by type and name. Identities were removed: any you had open as secure notes with their details written into the note, and the change is saved the next time the vault is saved.
- **Filter:** on All items and Archived, Filter narrows the grid by type (logins, cards, banks, notes) and by reused password, no password, no username, has notes or no icon, and sorts by name or by most items. Active filters show as removable pills under the title. On phones, the type pills under the title are quick type filters. Filters are kept in memory and reset when the page reloads. The password generator is on the Generator tab on phones; on desktop, the Add form suggests a password you accept with Tab.
- **Look:** sizes come from one type scale and one 4px spacing scale (`--fs-*` and `--s*` in `index.html`); fields and buttons share two heights (`--control`, `--control-sm`).
- **Select:** choose Select above the grid, tap items, then Archive (or Restore) or Delete them together. Esc leaves select mode.
- **Shortcuts:** `/` jumps to search, Esc locks the vault and Esc twice signs out.
- **Notifications:** errors from Firebase, the browser console, the connection and icon links that fail to load are listed under Notifications. They're kept in memory only and clear when the page reloads.
- **Database:** import items from a CSV (1Key, Chrome, Bitwarden, 1Password and most other exports; duplicates are skipped), export everything to CSV, or delete every item after typing a confirmation sentence. The exported CSV is not encrypted; delete it when you're done.
- **Icons:** each account has an optional Icon URL (any https:// image, such as a logo from an icon CDN) and a background color (hex, or pick one). Saving an account updates that icon and color for every account with the same name, including archived accounts. Leave both blank to show initials. Icons are loaded once per session and kept in memory, so searching or editing doesn't refetch them; a link that fails shows initials until you reload. Loading an icon tells that CDN which icon you asked for. The security policy allows images from any https:// host for this.
- Anyone else who signs in with Google is refused ("This Google account does not have access"). They may still show up as an unused user under Authentication > Users; that is harmless and you can delete them.

## If sign-in fails
- **Popup blocked or nothing happens on a phone:** the app falls back to a full-page redirect automatically.
- **Blank popup or a security error:** open the browser console. A "Refused to ..." message means the Content-Security-Policy in `firebase.json` needs one more host; tell me which one.
- **"This domain is not authorized":** Authentication > Settings > Authorized domains. Add the address you are using.

## Files
- `public/index.html`, `public/app.js`: the app
- `public/firebase-config.js`: your project config and the allowed email
- `firestore.rules`: only the verified allowed email can read or write the one vault document
- `firebase.json`: hosting plus security headers

## Known limits
- Not independently audited. For critical accounts (email, banking), a mature manager such as Bitwarden or KeePassXC is safer.
- The page loads the Geist fonts from Google Fonts, and the Firebase and Google sign-in scripts from Google. Icons are inline SVG. The security policy limits it to those hosts.
