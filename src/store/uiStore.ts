import { create } from 'zustand';

type Theme = 'light' | 'dark';
type MobileMenuState = 'closed' | 'open';

interface UIStore {
  theme: Theme;
  mobileMenu: MobileMenuState;
  searchOpen: boolean;
  filterDrawerOpen: boolean;
  activeModal: string | null;

  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  toggleMobileMenu: () => void;
  closeMobileMenu: () => void;
  toggleSearch: () => void;
  closeSearch: () => void;
  toggleFilterDrawer: () => void;
  closeFilterDrawer: () => void;
  openModal: (modalId: string) => void;
  closeModal: () => void;
}

export const useUIStore = create<UIStore>((set) => ({
  theme: 'light',
  mobileMenu: 'closed',
  searchOpen: false,
  filterDrawerOpen: false,
  activeModal: null,

  setTheme: (theme) => set({ theme }),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
  toggleMobileMenu: () =>
    set((s) => ({ mobileMenu: s.mobileMenu === 'closed' ? 'open' : 'closed' })),
  closeMobileMenu: () => set({ mobileMenu: 'closed' }),
  toggleSearch: () => set((s) => ({ searchOpen: !s.searchOpen })),
  closeSearch: () => set({ searchOpen: false }),
  toggleFilterDrawer: () => set((s) => ({ filterDrawerOpen: !s.filterDrawerOpen })),
  closeFilterDrawer: () => set({ filterDrawerOpen: false }),
  openModal: (modalId) => set({ activeModal: modalId }),
  closeModal: () => set({ activeModal: null }),
}));
