import { create } from 'zustand';
import {
  products as initialProducts,
  categories as initialCategories,
} from '@/data/mockData';
import { inventoryDB } from '@/lib/db/indexedDB';
import {
  COLLECTIONS,
  ensureCollectionSeeded,
  removeDocument,
  subscribeCollection,
  upsertDocument,
} from '@/lib/firebase/firestore';
import {
  seedMissingInventoryFromProducts,
  subscribeInventory,
} from '@/lib/firebase/inventory';
import { subscribeCrossTabSync } from '@/lib/sync/broadcastSync';
import type { Category, InventoryItem, Product } from '@/types';

const LS_PRODUCTS = 'fs_admin_products';
const LS_CATEGORIES = 'fs_admin_categories';

const BROKEN_BLAZER_IMAGE =
  'https://images.unsplash.com/photo-1594938298603-c8148c4b3f2d?w=800';
const BLAZER_IMAGES = [
  'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?w=800',
  'https://images.unsplash.com/photo-1551232864-3f0890e580d9?w=800',
];

function sanitizeProducts(list: Product[]): Product[] {
  return list.map((product) =>
    product.id === 'prod-001' && product.images.includes(BROKEN_BLAZER_IMAGE)
      ? { ...product, images: BLAZER_IMAGES }
      : product
  );
}

function readLocalProducts(): Product[] {
  try {
    const saved = localStorage.getItem(LS_PRODUCTS);
    if (!saved) return initialProducts;
    const parsed = JSON.parse(saved) as Product[];
    return parsed.length > 0 ? sanitizeProducts(parsed) : initialProducts;
  } catch {
    return initialProducts;
  }
}

function readLocalCategories(): Category[] {
  try {
    const saved = localStorage.getItem(LS_CATEGORIES);
    if (!saved) return initialCategories;
    const parsed = JSON.parse(saved) as Category[];
    return parsed.length > 0 ? parsed : initialCategories;
  } catch {
    return initialCategories;
  }
}

function writeLocalProducts(products: Product[]): void {
  try {
    localStorage.setItem(LS_PRODUCTS, JSON.stringify(products));
  } catch {
    // ignore storage quota errors
  }
}

function writeLocalCategories(categories: Category[]): void {
  try {
    localStorage.setItem(LS_CATEGORIES, JSON.stringify(categories));
  } catch {
    // ignore storage quota errors
  }
}

interface CatalogStore {
  products: Product[];
  categories: Category[];
  inventoryMap: Record<string, InventoryItem>;
  isSynced: boolean;
  inventorySynced: boolean;
  syncError: string | null;

  startSync: () => () => void;
  setProducts: (next: Product[]) => void;
  setCategories: (next: Category[]) => void;
  addProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => Product;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  addCategory: (cat: Omit<Category, 'id' | 'order'>) => Category;
  updateCategory: (id: string, updates: Partial<Category>) => void;
  deleteCategory: (id: string) => void;
}

let activeSyncRefCount = 0;
let stopSubscriptions: (() => void) | null = null;

export const useCatalogStore = create<CatalogStore>((set, get) => ({
  products: readLocalProducts(),
  categories: readLocalCategories(),
  inventoryMap: {},
  isSynced: false,
  inventorySynced: false,
  syncError: null,

  startSync: () => {
    activeSyncRefCount += 1;
    if (!stopSubscriptions) {
      let unsubProducts: (() => void) | null = null;
      let unsubCategories: (() => void) | null = null;
      let unsubInventory: (() => void) | null = null;
      let unsubCrossTab: (() => void) | null = null;
      let cancelled = false;

      unsubCrossTab = subscribeCrossTabSync((msg) => {
        if (msg.type === 'inventory:updated') {
          set((state) => {
            const nextMap = { ...state.inventoryMap };
            for (const item of msg.items) {
              nextMap[item.variantId] = item;
            }
            return { inventoryMap: nextMap };
          });
        }
      });

      const init = async () => {
        // Hydrate inventory from local IndexedDB immediately
        try {
          const localInv = await inventoryDB.getAll();
          if (localInv.length > 0 && !cancelled) {
            const localMap: Record<string, InventoryItem> = {};
            for (const item of localInv) {
              localMap[item.variantId] = item;
            }
            set({ inventoryMap: localMap });
          }
        } catch {
          // ignore IndexedDB read errors
        }

        try {
          await Promise.all([
            ensureCollectionSeeded(COLLECTIONS.products, get().products, (p) => p.id),
            ensureCollectionSeeded(COLLECTIONS.categories, get().categories, (c) => c.id),
          ]);
        } catch (err) {
          console.warn('[Firebase Catalog] Product/category seed skipped or failed:', err);
        }

        try {
          await seedMissingInventoryFromProducts(get().products);
        } catch (err) {
          console.warn('[Firebase Inventory] Initial stock seed failed:', err);
        }

        if (cancelled) return;

        unsubProducts = subscribeCollection<Product>(
          COLLECTIONS.products,
          (remoteProducts) => {
            if (remoteProducts.length > 0) {
              const sanitized = sanitizeProducts(remoteProducts).sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt)
              );
              writeLocalProducts(sanitized);
              set({ products: sanitized, isSynced: true, syncError: null });
              void seedMissingInventoryFromProducts(sanitized).catch((err) =>
                console.warn('[Firebase Inventory] Product stock seed failed:', err)
              );
            }
          },
          (err) => {
            console.warn('[Firebase Catalog] Products subscription error:', err);
            set({ syncError: err.message });
          }
        );

        unsubCategories = subscribeCollection<Category>(
          COLLECTIONS.categories,
          (remoteCategories) => {
            if (remoteCategories.length > 0) {
              const sorted = [...remoteCategories].sort((a, b) => a.order - b.order);
              writeLocalCategories(sorted);
              set({ categories: sorted, isSynced: true, syncError: null });
            }
          },
          (err) => {
            console.warn('[Firebase Catalog] Categories subscription error:', err);
            set({ syncError: err.message });
          }
        );

        unsubInventory = subscribeInventory(
          (remoteItems, meta) => {
            if (remoteItems.length === 0) {
              if (!meta.fromCache) {
                set({ inventorySynced: true, syncError: null });
              }
              return;
            }
            const nextMap: Record<string, InventoryItem> = { ...get().inventoryMap };
            for (const item of remoteItems) {
              nextMap[item.variantId] = item;
              void inventoryDB.put(item).catch(() => {});
            }
            set({ inventoryMap: nextMap, inventorySynced: !meta.fromCache, syncError: null });
          },
          (err) => {
            console.warn('[Firebase Catalog] Inventory subscription error:', err);
            set({ inventorySynced: false, syncError: err.message });
          }
        );
      };

      void init();

      stopSubscriptions = () => {
        cancelled = true;
        unsubCrossTab?.();
        unsubProducts?.();
        unsubCategories?.();
        unsubInventory?.();
        stopSubscriptions = null;
      };
    }

    return () => {
      activeSyncRefCount = Math.max(0, activeSyncRefCount - 1);
      if (activeSyncRefCount === 0 && stopSubscriptions) {
        stopSubscriptions();
      }
    };
  },

  setProducts: (next) => {
    const prev = get().products;
    set({ products: next });
    writeLocalProducts(next);
    void seedMissingInventoryFromProducts(next).catch((err) =>
      console.warn('[Firebase Inventory] Product stock seed failed:', err)
    );

    const nextIds = new Set(next.map((p) => p.id));
    for (const p of next) {
      void upsertDocument(COLLECTIONS.products, p.id, p).catch((err) =>
        console.warn('[Firebase Catalog] Failed to upsert product:', err)
      );
    }
    for (const old of prev) {
      if (!nextIds.has(old.id)) {
        void removeDocument(COLLECTIONS.products, old.id).catch((err) =>
          console.warn('[Firebase Catalog] Failed to delete product:', err)
        );
      }
    }
  },

  setCategories: (next) => {
    const prev = get().categories;
    set({ categories: next });
    writeLocalCategories(next);

    const nextIds = new Set(next.map((c) => c.id));
    for (const c of next) {
      void upsertDocument(COLLECTIONS.categories, c.id, c).catch((err) =>
        console.warn('[Firebase Catalog] Failed to upsert category:', err)
      );
    }
    for (const old of prev) {
      if (!nextIds.has(old.id)) {
        void removeDocument(COLLECTIONS.categories, old.id).catch((err) =>
          console.warn('[Firebase Catalog] Failed to delete category:', err)
        );
      }
    }
  },

  addProduct: (product) => {
    const now = new Date().toISOString();
    const newProduct: Product = {
      ...product,
      id: `prod-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    const next = [newProduct, ...get().products];
    set({ products: next });
    writeLocalProducts(next);
    void upsertDocument(COLLECTIONS.products, newProduct.id, newProduct).catch((err) =>
      console.warn('[Firebase Catalog] Failed to save new product:', err)
    );
    for (const variant of newProduct.variants) {
      const invItem: InventoryItem = {
        productId: newProduct.id,
        variantId: variant.id,
        sku: variant.sku,
        stock: variant.stock,
        minStock: 5,
        location: 'Tienda Principal',
        lastUpdated: now,
      };
      void inventoryDB.put(invItem).catch((err) =>
        console.warn('[IndexedDB Inventory] Failed to cache new variant:', err)
      );
    }
    void seedMissingInventoryFromProducts([newProduct]).catch((err) =>
      console.warn('[Firebase Inventory] Failed to seed new product:', err)
    );
    return newProduct;
  },

  updateProduct: (id, updates) => {
    const now = new Date().toISOString();
    let updatedProduct: Product | undefined;
    const next = get().products.map((p) => {
      if (p.id !== id) return p;
      updatedProduct = { ...p, ...updates, updatedAt: now };
      return updatedProduct;
    });
    set({ products: next });
    writeLocalProducts(next);
    if (updatedProduct) {
      void upsertDocument(COLLECTIONS.products, id, updatedProduct).catch((err) =>
        console.warn('[Firebase Catalog] Failed to update product:', err)
      );
      void seedMissingInventoryFromProducts([updatedProduct]).catch((err) =>
        console.warn('[Firebase Inventory] Failed to seed updated product:', err)
      );
    }
  },

  deleteProduct: (id) => {
    const next = get().products.filter((p) => p.id !== id);
    set({ products: next });
    writeLocalProducts(next);
    void removeDocument(COLLECTIONS.products, id).catch((err) =>
      console.warn('[Firebase Catalog] Failed to delete product:', err)
    );
  },

  addCategory: (cat) => {
    const newCat: Category = {
      ...cat,
      id: `cat-${Date.now()}`,
      order: get().categories.length + 1,
    };
    const next = [...get().categories, newCat];
    set({ categories: next });
    writeLocalCategories(next);
    void upsertDocument(COLLECTIONS.categories, newCat.id, newCat).catch((err) =>
      console.warn('[Firebase Catalog] Failed to add category:', err)
    );
    return newCat;
  },

  updateCategory: (id, updates) => {
    let updatedCat: Category | undefined;
    const next = get().categories.map((c) => {
      if (c.id !== id) return c;
      updatedCat = { ...c, ...updates };
      return updatedCat;
    });
    set({ categories: next });
    writeLocalCategories(next);
    if (updatedCat) {
      void upsertDocument(COLLECTIONS.categories, id, updatedCat).catch((err) =>
        console.warn('[Firebase Catalog] Failed to update category:', err)
      );
    }
  },

  deleteCategory: (id) => {
    const next = get().categories.filter((c) => c.id !== id);
    set({ categories: next });
    writeLocalCategories(next);
    void removeDocument(COLLECTIONS.categories, id).catch((err) =>
      console.warn('[Firebase Catalog] Failed to delete category:', err)
    );
  },
}));
