/**
 * Firebase settings come from Vite environment variables (set in Vercel).
 * These values are not secrets: Firebase web config is public by design and
 * access is enforced by the Firestore security rules in firestore.rules.
 * Without them the app runs exactly as before: local only, no account option.
 */
import { isNativeApp } from '../native/platform';

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || undefined,
};

export const isCloudConfigured = (): boolean =>
  Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);

/**
 * Accounts can be used here. In the phone apps, sign-in needs native Google/Apple
 * sign-in (web pop-ups are blocked inside apps); until that ships the apps stay local-only.
 */
export const isCloudAvailable = (): boolean => isCloudConfigured() && !isNativeApp();

/** Sign in with Apple needs an Apple Developer account; the button stays hidden until it is set up. */
export const isAppleSignInEnabled = (): boolean => env.VITE_AUTH_APPLE === 'true';

/** Local development and tests: talk to the Firebase emulators instead of the real project. */
export const firebaseEmulatorsEnabled = (): boolean => env.VITE_FIREBASE_EMULATORS === 'true';
