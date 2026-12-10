import { create } from 'zustand';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import type { User, UserRole } from '../types';
import { auth, trackEvent } from '../lib/firebase/client';
import { COLLECTIONS, fetchDocument, upsertDocument } from '../lib/firebase/firestore';

interface AuthStore {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  login: (email: string, password: string) => Promise<void>;
  loginAsDemo: (role?: 'admin' | 'staff' | 'customer') => Promise<void>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
  clearError: () => void;
}

interface FirestoreUserProfile {
  id?: string;
  email?: string;
  name?: string;
  role?: UserRole;
  avatarUrl?: string;
  createdAt?: string;
}

const DEMO_USER_STORAGE_KEY = 'fs_demo_user';

async function resolveFirebaseUserProfile(fbUser: FirebaseUser): Promise<User> {
  if (fbUser.isAnonymous) {
    const savedDemo = localStorage.getItem(DEMO_USER_STORAGE_KEY);
    if (savedDemo) {
      try {
        const demoUser = JSON.parse(savedDemo) as User;
        if (demoUser.id === fbUser.uid) return demoUser;
      } catch {
        localStorage.removeItem(DEMO_USER_STORAGE_KEY);
      }
    }

    return {
      id: fbUser.uid,
      email: '',
      name: 'Empleado TPV Demo',
      role: 'staff',
      createdAt: fbUser.metadata.creationTime ?? new Date().toISOString(),
    };
  }

  const fallbackName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Usuario';
  const fallbackUser: User = {
    id: fbUser.uid,
    email: fbUser.email ?? '',
    name: fallbackName,
    role: 'admin',
    avatarUrl: fbUser.photoURL ?? undefined,
    createdAt: fbUser.metadata.creationTime ?? new Date().toISOString(),
  };

  try {
    const profile = await fetchDocument<FirestoreUserProfile>(COLLECTIONS.users, fbUser.uid);
    if (profile) {
      return {
        id: fbUser.uid,
        email: profile.email ?? fbUser.email ?? '',
        name: profile.name ?? fallbackName,
        role: profile.role ?? 'admin',
        avatarUrl: profile.avatarUrl ?? fbUser.photoURL ?? undefined,
        createdAt: profile.createdAt ?? fallbackUser.createdAt,
      };
    }

    // Create initial user profile document in Firestore on first login
    await upsertDocument(COLLECTIONS.users, fbUser.uid, fallbackUser);
  } catch (err) {
    console.warn('[Firebase Auth] Could not sync user profile with Firestore:', err);
  }

  return fallbackUser;
}

function getFirebaseAuthErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email o contraseña incorrectos.';
    case 'auth/invalid-email':
      return 'El formato del email no es válido.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    case 'auth/network-request-failed':
      return 'Error de conexión con Firebase.';
    default:
      return err instanceof Error ? err.message : 'Error al iniciar sesión';
  }
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  login: async (email, password) => {
    set({ isLoading: true, error: null });

    const isDemoLogin =
      (email === 'admin@demo.com' && password === 'admin123') ||
      email.toLowerCase().includes('demo');

    try {
      if (isDemoLogin) {
        const credential = await signInAnonymously(auth);
        const user: User = {
          id: credential.user.uid,
          email: email || 'admin@demo.com',
          name: 'Administrador Demo',
          role: 'admin',
          createdAt:
            credential.user.metadata.creationTime ?? new Date().toISOString(),
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(user));
        set({ user, isAuthenticated: true, isLoading: false, error: null });
        trackEvent('login', { method: 'demo_anonymous' });
        return;
      }

      const credential = await signInWithEmailAndPassword(auth, email, password);
      localStorage.removeItem(DEMO_USER_STORAGE_KEY);
      const user = await resolveFirebaseUserProfile(credential.user);
      set({ user, isAuthenticated: true, isLoading: false, error: null });
      trackEvent('login', { method: 'firebase_email' });
    } catch (err: unknown) {
      set({
        error: getFirebaseAuthErrorMessage(err),
        isLoading: false,
      });
    }
  },

  loginAsDemo: async (role = 'admin') => {
    set({ isLoading: true, error: null });
    try {
      const credential = await signInAnonymously(auth);
      const demoUser: User = {
        id: credential.user.uid,
        email: `${role}@demo.com`,
        name: role === 'admin' ? 'Administrador Demo' : 'Empleado TPV Demo',
        role,
        createdAt:
          credential.user.metadata.creationTime ?? new Date().toISOString(),
      };
      localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(demoUser));
      set({ user: demoUser, isAuthenticated: true, isLoading: false, error: null });
      trackEvent('login', { method: `demo_${role}_anonymous` });
    } catch (err: unknown) {
      set({
        error: getFirebaseAuthErrorMessage(err),
        isLoading: false,
      });
    }
  },

  logout: async () => {
    localStorage.removeItem(DEMO_USER_STORAGE_KEY);
    try {
      await signOut(auth);
    } catch {
      // ignore signOut errors when offline
    }
    set({ user: null, isAuthenticated: false });
  },

  checkSession: async () => {
    set({ isLoading: true });

    // Check active Firebase Auth session first
    const fbUser = await new Promise<FirebaseUser | null>((resolve) => {
      const unsubscribe = onAuthStateChanged(
        auth,
        (currentUser) => {
          unsubscribe();
          resolve(currentUser);
        },
        () => {
          unsubscribe();
          resolve(null);
        }
      );
    });

    if (fbUser) {
      const user = await resolveFirebaseUserProfile(fbUser);
      set({ user, isAuthenticated: true, isLoading: false });
      return;
    }

    // Fallback to local demo session if present
    try {
      const savedDemo = localStorage.getItem(DEMO_USER_STORAGE_KEY);
      if (savedDemo) {
        const user = JSON.parse(savedDemo) as User;
        set({ user, isAuthenticated: true, isLoading: false });
        return;
      }
    } catch {
      // ignore invalid stored JSON
    }

    set({ isLoading: false });
  },

  clearError: () => set({ error: null }),
}));
