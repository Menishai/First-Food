/**
 * Loads the Firebase SDK on demand. Parents who never sign in never download it.
 * This is the only file that imports Firebase packages.
 */
import { firebaseConfig, isCloudConfigured, firebaseEmulatorsEnabled } from './config';

const loadKit = async () => {
  const [appMod, authMod, fsMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.initializeAuth(app, {
    persistence: [authMod.indexedDBLocalPersistence, authMod.browserLocalPersistence],
    popupRedirectResolver: authMod.browserPopupRedirectResolver,
  });
  auth.languageCode = 'he';
  const db = fsMod.initializeFirestore(app, { ignoreUndefinedProperties: true });
  if (firebaseEmulatorsEnabled()) {
    authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fsMod.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return { app, auth, db, authMod, fsMod };
};

export type FirebaseKit = Awaited<ReturnType<typeof loadKit>>;

let kitPromise: Promise<FirebaseKit> | null = null;

export const getFirebase = (): Promise<FirebaseKit> => {
  if (!isCloudConfigured()) return Promise.reject(new Error('cloud-not-configured'));
  if (!kitPromise) {
    kitPromise = loadKit().catch(err => {
      kitPromise = null; // allow a retry (e.g. the chunk failed to download offline)
      throw err;
    });
  }
  return kitPromise;
};
