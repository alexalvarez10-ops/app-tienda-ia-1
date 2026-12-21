import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import {
  getAuth,
  signInAnonymously,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBPKQUqMugLKJTO7cl09CGgywq-dO3IOk0',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'tpvtienda-98584.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'tpvtienda-98584',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'tpvtienda-98584.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '100130403030',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:100130403030:web:7353e4c220429e579bcf77',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-N5B29G40TW',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://tpvtienda-98584-default-rtdb.firebaseio.com',
};

export const FIRESTORE_DATABASE_ID =
  import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)';

const existingApp = getApps().length > 0;
export const app: FirebaseApp = existingApp ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);

export async function ensureCheckoutIdentity(): Promise<FirebaseUser> {
  if (auth.currentUser) return auth.currentUser;
  const credential = await signInAnonymously(auth);
  return credential.user;
}

function initDb(firebaseApp: FirebaseApp): Firestore {
  try {
    return initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      ignoreUndefinedProperties: true,
      experimentalAutoDetectLongPolling: true,
    }, FIRESTORE_DATABASE_ID);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'failed-precondition' || code === 'already-exists') {
      return getFirestore(firebaseApp, FIRESTORE_DATABASE_ID);
    }
    throw error;
  }
}

export const db: Firestore = initDb(app);
export const storage: FirebaseStorage = getStorage(app);
export const functions: Functions = getFunctions(
  app,
  import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || 'europe-west1'
);

let analyticsInstance: Analytics | null = null;
const analyticsReady: Promise<Analytics | null> =
  typeof window !== 'undefined'
    ? isSupported()
        .then((supported) => {
          if (supported) {
            analyticsInstance = getAnalytics(app);
          }
          return analyticsInstance;
        })
        .catch(() => null)
    : Promise.resolve(null);

export async function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (analyticsInstance) return analyticsInstance;
  return analyticsReady;
}

export function trackEvent(eventName: string, params?: Record<string, unknown>): void {
  void getFirebaseAnalytics().then((analytics) => {
    if (!analytics) return;
    try {
      logEvent(analytics, eventName, params);
    } catch {
      // Ignore analytics errors in restricted browsers
    }
  });
}
