/**
 * Per-deployment settings, read from .env.local at build time (see .env.example).
 * They identify the Firebase project; they are not secrets. Firestore rules enforce who can read the vault.
 */
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

/** The one Google account this deployment is for. Used as the sign-in hint; the rules enforce it. */
export const allowedEmail = import.meta.env.VITE_ALLOWED_EMAIL ?? '';

/** PBKDF2 iterations for new vaults. Existing vaults keep the count they were created with. */
export const KEY_ITERATIONS = 600_000;

/** The vault locks itself after this long without a click, key press or touch. */
export const IDLE_LOCK_MS = 5 * 60 * 1000;
