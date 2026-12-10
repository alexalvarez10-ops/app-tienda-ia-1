import { useMemo } from 'react';
import { useCatalogStore } from '@/store/catalogStore';
import type { Product, Category } from '@/types';

export type SortOption = 'relevance' | 'price-asc' | 'price-desc' | 'newest';

export interface ProductFilters {
  categorySlug?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sizes?: string[];
  colors?: string[];
  inStockOnly?: boolean;
  onSaleOnly?: boolean;
  newArrivalOnly?: boolean;
  featuredOnly?: boolean;
  sortBy?: SortOption;
}

export function getEffectivePrice(product: Product): number {
  return product.onSale && product.salePrice !== undefined
    ? product.salePrice
    : product.price;
}

export function getTotalStock(product: Product): number {
  return product.variants.reduce((sum, v) => sum + v.stock, 0);
}

/**
 * Filter, search, and sort products from Firebase-synced catalog store.
 */
export function useProducts(filters: ProductFilters = {}) {
  const rawProducts = useCatalogStore((s) => s.products);
  const catalogCategories = useCatalogStore((s) => s.categories);
  const inventoryMap = useCatalogStore((s) => s.inventoryMap);

  // Overlay real-time shared inventory stock onto product variants
  const catalogProducts = useMemo(() => {
    if (Object.keys(inventoryMap).length === 0) return rawProducts;
    return rawProducts.map((product) => ({
      ...product,
      variants: product.variants.map((variant) => {
        const live = inventoryMap[variant.id];
        return live !== undefined ? { ...variant, stock: live.stock } : variant;
      }),
    }));
  }, [rawProducts, inventoryMap]);

  const {
    categorySlug,
    search,
    minPrice,
    maxPrice,
    sizes,
    colors,
    inStockOnly,
    onSaleOnly,
    newArrivalOnly,
    featuredOnly,
    sortBy = 'relevance',
  } = filters;

  const filteredProducts = useMemo(() => {
    let result = [...catalogProducts];

    // Special virtual categories: novedades & rebajas
    if (categorySlug) {
      const normalized = categorySlug.toLowerCase();
      if (normalized === 'novedades') {
        result = result.filter((p) => p.newArrival);
      } else if (normalized === 'rebajas') {
        result = result.filter((p) => p.onSale);
      } else if (normalized !== 'todos' && normalized !== 'all') {
        const matchedCat = catalogCategories.find(
          (c) => c.slug.toLowerCase() === normalized || c.id === categorySlug
        );
        if (matchedCat) {
          result = result.filter((p) => p.categoryId === matchedCat.id);
        }
      }
    }

    if (search && search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          (p.subcategory && p.subcategory.toLowerCase().includes(q)) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    if (minPrice !== undefined) {
      result = result.filter((p) => getEffectivePrice(p) >= minPrice);
    }

    if (maxPrice !== undefined) {
      result = result.filter((p) => getEffectivePrice(p) <= maxPrice);
    }

    if (sizes && sizes.length > 0) {
      result = result.filter((p) =>
        p.variants.some((v) => sizes.includes(v.size) && v.stock > 0)
      );
    }

    if (colors && colors.length > 0) {
      result = result.filter((p) =>
        p.variants.some((v) =>
          colors.some((c) => v.color.toLowerCase() === c.toLowerCase())
        )
      );
    }

    if (inStockOnly) {
      result = result.filter((p) => getTotalStock(p) > 0);
    }

    if (onSaleOnly) {
      result = result.filter((p) => p.onSale);
    }

    if (newArrivalOnly) {
      result = result.filter((p) => p.newArrival);
    }

    if (featuredOnly) {
      result = result.filter((p) => p.featured);
    }

    // Sorting
    switch (sortBy) {
      case 'price-asc':
        result.sort((a, b) => getEffectivePrice(a) - getEffectivePrice(b));
        break;
      case 'price-desc':
        result.sort((a, b) => getEffectivePrice(b) - getEffectivePrice(a));
        break;
      case 'newest':
        result.sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        break;
      case 'relevance':
      default:
        result.sort((a, b) => Number(b.featured) - Number(a.featured));
        break;
    }

    return result;
  }, [
    catalogProducts,
    catalogCategories,
    categorySlug,
    search,
    minPrice,
    maxPrice,
    sizes,
    colors,
    inStockOnly,
    onSaleOnly,
    newArrivalOnly,
    featuredOnly,
    sortBy,
  ]);

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    catalogProducts.forEach((p) => p.variants.forEach((v) => set.add(v.size)));
    return Array.from(set);
  }, [catalogProducts]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    catalogProducts.forEach((p) =>
      p.variants.forEach((v) => {
        if (!map.has(v.color)) {
          map.set(v.color, v.colorHex ?? '#000000');
        }
      })
    );
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [catalogProducts]);

  const priceBounds = useMemo(() => {
    if (catalogProducts.length === 0) return { min: 0, max: 200 };
    const prices = catalogProducts.map(getEffectivePrice);
    return {
      min: Math.floor(Math.min(...prices)),
      max: Math.ceil(Math.max(...prices)),
    };
  }, [catalogProducts]);

  const getProductById = (id: string): Product | undefined =>
    catalogProducts.find((p) => p.id === id);

  const getCategoryBySlug = (slug: string): Category | undefined =>
    catalogCategories.find((c) => c.slug.toLowerCase() === slug.toLowerCase());

  return {
    products: filteredProducts,
    allProducts: catalogProducts,
    categories: catalogCategories,
    availableSizes,
    availableColors,
    priceBounds,
    getProductById,
    getCategoryBySlug,
  };
}
