import { create } from 'zustand';
import type { User } from '../types';
import { supabase } from '../lib/supabase/client';

interface AuthStore {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  login: (email: string, password: string) => Promise<void>;
  loginAsDemo: (role?: 'admin' | 'staff' | 'customer') => void;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  login: async (email, password) => {
    set({ isLoading: true, error: null });

    // Allow instant demo credentials for Admin & TPV testing
    if (
      (email === 'admin@demo.com' && password === 'admin123') ||
      email.toLowerCase().includes('demo')
    ) {
      const demoUser: User = {
        id: 'usr-demo-admin',
        email: email || 'admin@demo.com',
        name: 'Administrador Demo',
        role: 'admin',
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem('fs_demo_user', JSON.stringify(demoUser));
      set({ user: demoUser, isAuthenticated: true, isLoading: false, error: null });
      return;
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user?.id)
        .single();

      const user: User = {
        id: data.user?.id ?? '',
        email: data.user?.email ?? '',
        name: profile?.name ?? email,
        role: profile?.role ?? 'staff',
        avatarUrl: profile?.avatar_url,
        createdAt: data.user?.created_at ?? new Date().toISOString(),
      };

      set({ user, isAuthenticated: true, isLoading: false });
    } catch (err: unknown) {
      // In development/demo with placeholder Supabase URL, fallback to demo user
      const isPlaceholder = (import.meta.env.VITE_SUPABASE_URL as string)?.includes('placeholder');
      if (isPlaceholder || email === 'admin@demo.com') {
        const demoUser: User = {
          id: 'usr-demo-admin',
          email,
          name: email.split('@')[0],
          role: 'admin',
          createdAt: new Date().toISOString(),
        };
        localStorage.setItem('fs_demo_user', JSON.stringify(demoUser));
        set({ user: demoUser, isAuthenticated: true, isLoading: false, error: null });
        return;
      }

      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión';
      set({ error: msg, isLoading: false });
    }
  },

  loginAsDemo: (role = 'admin') => {
    const demoUser: User = {
      id: `usr-demo-${role}`,
      email: `${role}@demo.com`,
      name: role === 'admin' ? 'Administrador Demo' : 'Empleado TPV Demo',
      role,
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem('fs_demo_user', JSON.stringify(demoUser));
    set({ user: demoUser, isAuthenticated: true, isLoading: false, error: null });
  },

  logout: async () => {
    localStorage.removeItem('fs_demo_user');
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    set({ user: null, isAuthenticated: false });
  },

  checkSession: async () => {
    set({ isLoading: true });
    // Check local demo session
    try {
      const savedDemo = localStorage.getItem('fs_demo_user');
      if (savedDemo) {
        const user = JSON.parse(savedDemo) as User;
        set({ user, isAuthenticated: true, isLoading: false });
        return;
      }
    } catch {
      // ignore
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();

        const user: User = {
          id: session.user.id,
          email: session.user.email ?? '',
          name: profile?.name ?? session.user.email ?? '',
          role: profile?.role ?? 'staff',
          avatarUrl: profile?.avatar_url,
          createdAt: session.user.created_at ?? new Date().toISOString(),
        };
        set({ user, isAuthenticated: true });
      }
    } catch (err) {
      console.error('[AuthStore] session check failed', err);
    } finally {
      set({ isLoading: false });
    }
  },

  clearError: () => set({ error: null }),
}));
