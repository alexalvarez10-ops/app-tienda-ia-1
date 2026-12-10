import { useCallback, useMemo } from 'react';
import { useFavoritesStore } from '@/store/favoritesStore';
import { useCatalogStore } from '@/store/catalogStore';
import type { Product } from '@/types';

/**
 * Favorites operations wrapping Zustand favoritesStore + IndexedDB sync.
 */
export function useFavorites() {
  const items = useFavoritesStore((s) => s.items);
  const allProducts = useCatalogStore((s) => s.products);
  const addFavorite = useFavoritesStore((s) => s.addFavorite);
  const removeFavorite = useFavoritesStore((s) => s.removeFavorite);
  const isFavorite = useFavoritesStore((s) => s.isFavorite);
  const loadFromDB = useFavoritesStore((s) => s.loadFromDB);

  const toggleFavorite = useCallback(
    (productId: string) => {
      if (isFavorite(productId)) {
        removeFavorite(productId);
        return false;
      }
      addFavorite(productId);
      return true;
    },
    [addFavorite, removeFavorite, isFavorite]
  );

  const favoriteProducts = useMemo<Product[]>(() => {
    const ids = new Set(items.map((i) => i.productId));
    return allProducts.filter((p) => ids.has(p.id));
  }, [items, allProducts]);

  return {
    items,
    favoriteProducts,
    count: items.length,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    isFavorite,
    loadFromDB,
  };
}
