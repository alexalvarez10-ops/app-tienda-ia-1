import { create } from 'zustand';
import {
  onAuthStateChanged,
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
  active?: boolean;
}

async function resolveFirebaseUserProfile(fbUser: FirebaseUser): Promise<User> {
  const fallbackName = fbUser.displayName || fbUser.email?.split('@')[0] || 'Usuario';
  const fallbackUser: User = {
    id: fbUser.uid,
    email: fbUser.email ?? '',
    name: fallbackName,
    role: 'customer',
    avatarUrl: fbUser.photoURL ?? undefined,
    createdAt: fbUser.metadata.creationTime ?? new Date().toISOString(),
    active: false,
  };

  const profile = await fetchDocument<FirestoreUserProfile>(COLLECTIONS.users, fbUser.uid);
  if (profile) {
    return {
      id: fbUser.uid,
      email: profile.email ?? fbUser.email ?? '',
      name: profile.name ?? fallbackName,
      role: profile.role ?? 'customer',
      avatarUrl: profile.avatarUrl ?? fbUser.photoURL ?? undefined,
      createdAt: profile.createdAt ?? fallbackUser.createdAt,
      active: profile.active === true,
    };
  }

  await upsertDocument(COLLECTIONS.users, fbUser.uid, fallbackUser);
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
  isLoading: true,
  error: null,

  login: async (email, password) => {
    set({ isLoading: true, error: null });

    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      const user = await resolveFirebaseUserProfile(credential.user);
      if (user.active !== true || !['admin', 'staff'].includes(user.role)) {
        set({
          user,
          isAuthenticated: true,
          isLoading: false,
          error: 'La cuenta no tiene permisos de personal activos. Contacta con el administrador.',
        });
        return;
      }
      set({ user, isAuthenticated: true, isLoading: false, error: null });
      trackEvent('login', { method: 'firebase_email' });
    } catch (err: unknown) {
      set({
        error: getFirebaseAuthErrorMessage(err),
        isLoading: false,
      });
    }
  },

  logout: async () => {
    try {
      await signOut(auth);
      set({ user: null, isAuthenticated: false, error: null });
    } catch (err) {
      set({ error: getFirebaseAuthErrorMessage(err) });
    }
  },

  checkSession: async () => {
    set({ isLoading: true });

    try {
      const fbUser = await new Promise<FirebaseUser | null>((resolve, reject) => {
        const unsubscribe = onAuthStateChanged(
          auth,
          (currentUser) => {
            unsubscribe();
            resolve(currentUser);
          },
          (error) => {
            unsubscribe();
            reject(error);
          }
        );
      });

      if (fbUser) {
        const user = await resolveFirebaseUserProfile(fbUser);
        set({ user, isAuthenticated: true, isLoading: false, error: null });
        return;
      }

      set({ user: null, isAuthenticated: false, isLoading: false, error: null });
    } catch (err) {
      set({
        isLoading: false,
        error: getFirebaseAuthErrorMessage(err),
      });
    }
  },

  clearError: () => set({ error: null }),
}));
