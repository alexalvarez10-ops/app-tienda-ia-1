import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, logEvent, type Analytics } from 'firebase/analytics';
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';
import {
  initializeFirestore,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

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

const existingApp = getApps().length > 0;
export const app: FirebaseApp = existingApp ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);

let firebaseAuthBootstrap: Promise<FirebaseUser> | null = null;

export function ensureFirebaseAuthenticated(): Promise<FirebaseUser> {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (firebaseAuthBootstrap) return firebaseAuthBootstrap;

  firebaseAuthBootstrap = new Promise<FirebaseUser>((resolve, reject) => {
    let unsubscribe = () => {};
    unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        unsubscribe();
        if (user) {
          resolve(user);
          return;
        }
        void signInAnonymously(auth).then(
          (credential) => resolve(credential.user),
          reject
        );
      },
      (error) => {
        unsubscribe();
        reject(error);
      }
    );
  }).finally(() => {
    firebaseAuthBootstrap = null;
  });

  return firebaseAuthBootstrap;
}

export const realtimeDatabase: Database = getDatabase(
  app,
  firebaseConfig.databaseURL || undefined
);

function initDb(firebaseApp: FirebaseApp): Firestore {
  try {
    return initializeFirestore(firebaseApp, {
      ignoreUndefinedProperties: true,
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    // Already initialized (e.g. Vite HMR)
    return getFirestore(firebaseApp);
  }
}

export const db: Firestore = initDb(app);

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
