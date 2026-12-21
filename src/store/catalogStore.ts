import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { inventoryDB } from '@/lib/db/indexedDB';
import {
  COLLECTIONS,
  removeDocument,
  subscribeCollection,
  upsertDocument,
} from '@/lib/firebase/firestore';
import {
  seedMissingInventoryFromProducts,
} from '@/lib/firebase/inventory';
import { subscribeCrossTabSync } from '@/lib/sync/broadcastSync';
import type { Category, InventoryItem, Product } from '@/types';
import {
  products as initialProducts,
  categories as initialCategories,
} from '@/data/mockData';

const LS_PRODUCTS = 'fs_admin_products';
const LS_CATEGORIES = 'fs_admin_categories';

function readLocalProducts(): Product[] {
  try {
    const saved = localStorage.getItem(LS_PRODUCTS);
    if (!saved) return initialProducts;
    const parsed = JSON.parse(saved) as Product[];
    return Array.isArray(parsed) && parsed.length > 0 ? mergeInitialProducts(parsed) : initialProducts;
  } catch {
    return initialProducts;
  }
}

function readLocalCategories(): Category[] {
  try {
    const saved = localStorage.getItem(LS_CATEGORIES);
    if (!saved) return initialCategories;
    const parsed = JSON.parse(saved) as Category[];
    return Array.isArray(parsed) && parsed.length > 0 ? mergeInitialCategories(parsed) : initialCategories;
  } catch {
    return initialCategories;
  }
}

function mergeInitialProducts(products: Product[]): Product[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  for (const product of initialProducts) {
    if (!byId.has(product.id)) byId.set(product.id, product);
  }
  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function mergeInitialCategories(categories: Category[]): Category[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  for (const category of initialCategories) {
    if (!byId.has(category.id)) byId.set(category.id, category);
  }
  return Array.from(byId.values()).sort((a, b) => a.order - b.order);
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
  addProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addCategory: (cat: Omit<Category, 'id' | 'order'>) => Promise<Category>;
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

        if (cancelled) return;

        for (const product of get().products) {
          void upsertDocument(COLLECTIONS.products, product.id, product).catch((err) =>
            console.warn('[Firebase Catalog] Failed to seed product:', err)
          );
        }
        for (const category of get().categories) {
          void upsertDocument(COLLECTIONS.categories, category.id, category).catch((err) =>
            console.warn('[Firebase Catalog] Failed to seed category:', err)
          );
        }
        void seedMissingInventoryFromProducts(get().products).catch((err) =>
          console.warn('[Firebase Inventory] Failed to seed product inventory:', err)
        );

        unsubProducts = subscribeCollection<Product>(
          COLLECTIONS.products,
          (remoteProducts) => {
            const sorted = mergeInitialProducts(
              remoteProducts.filter((product) => !product.archivedAt)
            );
            writeLocalProducts(sorted);
            set({ products: sorted, isSynced: true, syncError: null });
            void seedMissingInventoryFromProducts(sorted).catch((err) =>
              console.warn('[Firebase Inventory] Failed to seed product inventory:', err)
            );
          },
          (err) => {
            console.warn('[Firebase Catalog] Products subscription error:', err);
            set({ syncError: err.message });
          }
        );

        unsubCategories = subscribeCollection<Category>(
          COLLECTIONS.categories,
          (remoteCategories) => {
            const sorted = mergeInitialCategories(
              remoteCategories.filter((category) => !category.archivedAt)
            );
            writeLocalCategories(sorted);
            set({ categories: sorted, isSynced: true, syncError: null });
          },
          (err) => {
            console.warn('[Firebase Catalog] Categories subscription error:', err);
            set({ syncError: err.message });
          }
        );

      };

      void init();

      stopSubscriptions = () => {
        cancelled = true;
        unsubCrossTab?.();
        unsubProducts?.();
        unsubCategories?.();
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

  addProduct: async (product) => {
    const now = new Date().toISOString();
    const newProduct: Product = {
      ...product,
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    await upsertDocument(COLLECTIONS.products, newProduct.id, newProduct);
    const next = [newProduct, ...get().products];
    set({ products: next });
    writeLocalProducts(next);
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

  updateProduct: async (id, updates) => {
    const now = new Date().toISOString();
    let updatedProduct: Product | undefined;
    const next = get().products.map((p) => {
      if (p.id !== id) return p;
      updatedProduct = { ...p, ...updates, updatedAt: now };
      return updatedProduct;
    });
    if (!updatedProduct) throw new Error('No se encontró el producto que quieres editar.');
    await upsertDocument(COLLECTIONS.products, id, updatedProduct);
    set({ products: next });
    writeLocalProducts(next);
    void seedMissingInventoryFromProducts([updatedProduct]).catch((err) =>
      console.warn('[Firebase Inventory] Failed to seed updated product:', err)
    );
  },

  deleteProduct: async (id) => {
    const archivedAt = new Date().toISOString();
    await upsertDocument(COLLECTIONS.products, id, {
      archivedAt,
      updatedAt: archivedAt,
    });
    const next = get().products.filter((p) => p.id !== id);
    set({ products: next });
    writeLocalProducts(next);
  },

  addCategory: async (cat) => {
    const newCat: Category = {
      ...cat,
      id: uuidv4(),
      order: get().categories.length + 1,
    };
    await upsertDocument(COLLECTIONS.categories, newCat.id, newCat);
    const next = [...get().categories, newCat];
    set({ categories: next });
    writeLocalCategories(next);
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
    const archivedAt = new Date().toISOString();
    const next = get().categories.filter((c) => c.id !== id);
    set({ categories: next });
    writeLocalCategories(next);
    void upsertDocument(COLLECTIONS.categories, id, { archivedAt }).catch((err) =>
      console.error('[Firebase Catalog] Failed to archive category:', err)
    );
  },
}));
