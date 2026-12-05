# 1Key

**Your keys. Your vault. Your control.**

1Key is a self-hosted password manager designed to keep your credentials and sensitive information in one place. Built with React and TypeScript, it encrypts vault data directly in the browser before syncing it to Firebase.

Each deployment is configured for a single verified Google account, giving you a private vault that you control.

## Overview

1Key goes beyond storing usernames and passwords. It provides a flexible place to organize credentials, financial information, personal documents, recovery details, and other sensitive data.

- **Client-side encryption** — Vault data is encrypted using AES-256-GCM before being uploaded to Firestore.
- **Flexible storage** — Store logins, payment cards, bank accounts, identity documents, memberships, recovery codes and phrases, and more.
- **Custom fields** — Add additional information to any item, including text (which can be hidden), PINs, questions, expiration dates, and multi-line text.
- **Vault organization** — Organize items into folders, archive older entries, and filter by type, expiration, and other details.
- **Encrypted backups** — Export and restore your vault using password-protected `.1key` backups.
- **Self-hosted** — Deploy your own instance with Firebase Hosting and Firestore.

## Features

### Vault

Store more than just passwords. Each item type has its own fields and layout to make sensitive information easier to manage.

| Item type | Description |
|---|---|
| Logins | Websites, usernames, passwords, and notes |
| Payment cards | Cardholder details, numbers, and expiration dates |
| Bank accounts | Account and routing information |
| ID documents | Passport, driver's license, and other identification |
| Memberships | Membership, policy, and group information |
| Recovery codes | Backup codes you tick off as you use them, or a recovery phrase whose words are revealed one at a time and copied only on a second tap |
| Secure notes | Store general sensitive information |

Servers, API credentials and recovery phrases used to be separate types. Existing items open automatically as logins (with their host, keys and other details kept as fields) or as recovery codes of the phrase kind; nothing is lost.

### Custom fields

Extend any item with additional information without needing a separate item type.

- **Text** — General-purpose information; the lock button hides it.
- **Website** — Validated web addresses with direct links.
- **Question** — Keep the answer hidden while displaying the question.
- **PIN** — Digit-only values with a numeric keypad.
- **Expires** — Track expiration dates and upcoming expirations.
- **Renews** — Track one-time, monthly, or yearly renewals.
- **Multi-line text** — Store addresses, lists, and other longer information.

### Organization

- Create folders to group related items.
- Archive items without removing them from their folders.
- Restore archived items or move them to the trash.
- Filter by item type, folder, expiration, renewal, and other details.
- Search and sort items by name or number of matching entries.
- Select multiple items to move, archive, restore, or delete them.
- Customize item icons and background colors.

### Security

- AES-256-GCM encryption happens in the browser before data reaches Firestore.
- A master password is required to encrypt and unlock the vault.
- Only the configured, verified Google account can access a deployment.
- Firestore rules restrict access to the authenticated user and validate vault updates.
- Sensitive fields remain masked until revealed.
- Copied passwords, card numbers, codes, and hidden custom fields are cleared from the clipboard after 60 seconds or when the vault locks.
- Automatic locking is configurable per device.

### Backup and portability

- Export the vault as an encrypted `.1key` backup.
- Restore from a backup using the master password associated with that backup.
- Import and export items through CSV.
- Preserve folders, archived state, icons, and colors through 1Key exports.
- Preview backup contents before restoring. Existing items are not replaced.

## Security Architecture

1Key is designed so that the vault is encrypted before it is uploaded to Firebase.

| Component | Purpose |
|---|---|
| Google Authentication | Verifies the account allowed to access the deployment |
| Master password | Used to encrypt and unlock vault data |
| AES-256-GCM | Encrypts vault contents in the browser |
| Cloud Firestore | Stores encrypted vault data |
| Firestore Security Rules | Restricts access and validates updates |
| Session Storage | Temporarily caches encrypted vault data for the current tab |

**A few important details:**

- The master password cannot be recovered if lost.
- Decrypted vault contents, encryption keys, and the master password are not stored in session storage.
- Sync occurs when signing in or unlocking; it is not real-time.
- Version-based saves prevent an older device from silently overwriting a newer vault.
- 1Key has not been independently security audited.

## Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| Encryption | Web Crypto API, AES-256-GCM |
| Hosting | Firebase Hosting |
| Styling | CSS |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 20.19 or newer
- A [Firebase](https://firebase.google.com/) project
- A Google account to authorize for your deployment

### 1. Clone the repository

```bash
git clone <repository-url>
cd 1key
npm install
```

### 2. Configure Firebase

Create a Firebase project and:

1. Enable Google sign-in under **Authentication → Sign-in method**.
2. Create a Cloud Firestore database in **Production mode**.
3. Register a web app under **Project settings → General → Your apps**.

### 3. Configure environment variables

Copy the example environment file:

```bash
cp .env.example .env.local
```

Fill in your Firebase web app configuration and set the Google account allowed to access the deployment:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_ALLOWED_EMAIL=
```

`.env.local` is gitignored. These values are included in the client-side application and are therefore visible to visitors. They are not authorization secrets; Firestore Security Rules enforce access.

### 4. Deploy

Log in to Firebase:

```bash
npx firebase-tools login
```

Deploy the application and its matching Firestore rules together:

```bash
npm run deploy
```

The deployment script builds the application, generates Firestore rules using your configured email, and deploys both Hosting and security rules.

Use `npm run deploy` rather than deploying `firebase.json` directly, so the application and its access rules remain synchronized.

Your deployment will be available at:

```text
https://PROJECT_ID.web.app
```

If necessary, add your Hosting domain under **Authentication → Settings → Authorized domains**.

## Development

Start the local development server:

```bash
npm run dev
```

Local development uses the Firebase project configured in `.env.local`. Add `localhost` and `127.0.0.1` to Firebase Authentication's authorized domains to enable local sign-in.

### Available scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run typecheck` | Run TypeScript checks |
| `npm run lint` | Run ESLint |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build |
| `npm run deploy:check` | Validate deployment configuration |
| `npm run deploy` | Deploy Hosting and Firestore rules |

## Project Structure

```text
1key/
├── public/                 # Icons, manifest, and static assets
├── scripts/
│   ├── deploy.mjs          # Deployment workflow
│   └── lib/
│       └── env.mjs         # Environment validation
├── src/
│   ├── components/
│   │   ├── common/         # Shared UI components
│   │   ├── screens/        # Application screens
│   │   ├── vault/          # Vault interface
│   │   ├── details/        # Item details
│   │   ├── filters/        # Filtering interface
│   │   └── dialogs/        # Dialogs and modals
│   ├── hooks/              # Session, vault, and UI hooks
│   ├── lib/                # Core application logic
│   │   ├── vault/          # Vault persistence and migration
│   │   ├── crypto.ts       # Encryption utilities
│   │   ├── items.ts        # Vault item types
│   │   ├── filters.ts      # Filtering and grouping
│   │   ├── csv.ts          # CSV import and export
│   │   └── password.ts     # Password utilities
│   ├── state/              # Shared UI state
│   ├── styles/             # Application stylesheets
│   ├── App.tsx             # Application entry component
│   └── main.tsx            # React entry point
├── .env.example            # Environment template
├── firebase.json           # Firebase Hosting configuration
├── firestore.rules         # Firestore rules template
├── index.html
├── package.json
└── vite.config.ts
```

## First Use

1. Open your deployed 1Key URL.
2. Sign in with the Google account configured in `VITE_ALLOWED_EMAIL`.
3. Create a master password to encrypt your vault.
4. Start adding and organizing your items.

On mobile, use **Add to Home Screen** to access 1Key like an installed application.

## Important Notes

- **Master password:** It cannot be recovered. Keep it somewhere safe.
- **Connectivity:** Saving requires an internet connection.
- **Synchronization:** Changes are checked when signing in or unlocking, not continuously in real time.
- **Backups:** Keep an encrypted backup of your vault somewhere secure.
- **Firebase configuration:** Restrict your Firebase API key to your Hosting domain in Google Cloud Console and configure a billing budget alert.