import { create } from 'zustand';
import type { FavoriteItem } from '../types';
import { favoritesDB } from '../lib/db/indexedDB';

interface FavoritesStore {
  items: FavoriteItem[];
  addFavorite: (productId: string) => void;
  removeFavorite: (productId: string) => void;
  isFavorite: (productId: string) => boolean;
  loadFromDB: () => Promise<void>;
}

export const useFavoritesStore = create<FavoritesStore>((set, get) => ({
  items: [],

  addFavorite: (productId) => {
    const id = `fav-${productId}`;
    if (get().items.some((i) => i.productId === productId)) return;
    const item: FavoriteItem = { id, productId, addedAt: new Date().toISOString() };
    set((s) => ({ items: [...s.items, item] }));
    favoritesDB.put(item).catch(console.error);
  },

  removeFavorite: (productId) => {
    const id = `fav-${productId}`;
    set((s) => ({ items: s.items.filter((i) => i.productId !== productId) }));
    favoritesDB.delete(id).catch(console.error);
  },

  isFavorite: (productId) => get().items.some((i) => i.productId === productId),

  loadFromDB: async () => {
    try {
      const items = await favoritesDB.getAll();
      set({ items });
    } catch (err) {
      console.error('[FavoritesStore] Failed to load from IndexedDB', err);
    }
  },
}));
