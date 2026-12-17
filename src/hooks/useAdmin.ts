import { useState, useEffect, useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
import { salesDB, ordersDB, ticketsDB, inventoryDB, configDB } from '@/lib/db/indexedDB';
import { useCatalogStore } from '@/store/catalogStore';
import {
  COLLECTIONS,
  fetchCollection,
  fetchDocument,
  mergeById,
  removeDocument,
  subscribeCollection,
  upsertDocument,
} from '@/lib/firebase/firestore';
import {
  getInventorySyncErrorMessage,
  seedMissingInventoryFromProducts,
  subscribeInventory,
  upsertInventoryItem,
} from '@/lib/firebase/inventory';
import {
  broadcastInventoryUpdate,
  subscribeCrossTabSync,
} from '@/lib/sync/broadcastSync';
import { functions } from '@/lib/firebase/client';
import type {
  Sale,
  Order,
  Ticket,
  InventoryItem,
  StoreConfig,
  User,
  PaymentMethod,
} from '@/types';

// ============================================================
// LocalStorage keys used only for offline caches
// ============================================================
const LS_PROMOTIONS = 'fs_admin_promotions';
const LS_EXTENDED_CONFIG = 'fs_admin_extended_config';
const DEMO_SALE_IDS = new Set(
  Array.from({ length: 6 }, (_, index) => `SALE-100${index + 1}`)
);
const DEMO_TICKET_IDS = new Set(
  Array.from({ length: 6 }, (_, index) => `TKT-100${index + 1}`)
);

// ============================================================
// Extended types for Admin features
// ============================================================
export interface Promotion {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  amount: number;
  expiry: string;
  active: boolean;
  description?: string;
  minPurchase?: number;
}

export interface ExtendedStoreConfig extends StoreConfig {
  razonSocial: string;
  nif: string;
  postalCode: string;
  city: string;
  province: string;
  country: string;
  paymentMethods: {
    cash: boolean;
    card: boolean;
    bizum: boolean;
    transfer: boolean;
  };
}

export const DEFAULT_EXTENDED_CONFIG: ExtendedStoreConfig = {
  storeName: '',
  razonSocial: '',
  nif: '',
  storeAddress: '',
  postalCode: '',
  city: '',
  province: '',
  country: '',
  storePhone: '',
  storeEmail: '',
  currency: 'EUR',
  taxRate: 0.21,
  logoUrl: '',
  primaryColor: '#000000',
  language: 'es',
  paymentMethods: {
    cash: true,
    card: true,
    bizum: true,
    transfer: false,
  },
};

// ============================================================
// 1. useProducts Hook (Products + Categories CRUD synced with Firebase)
// ============================================================
export function useProducts() {
  const products = useCatalogStore((s) => s.products);
  const categories = useCatalogStore((s) => s.categories);
  const addProduct = useCatalogStore((s) => s.addProduct);
  const updateProduct = useCatalogStore((s) => s.updateProduct);
  const deleteProduct = useCatalogStore((s) => s.deleteProduct);
  const addCategory = useCatalogStore((s) => s.addCategory);
  const updateCategory = useCatalogStore((s) => s.updateCategory);
  const deleteCategory = useCatalogStore((s) => s.deleteCategory);
  const setProducts = useCatalogStore((s) => s.setProducts);

  return {
    products,
    categories,
    addProduct,
    updateProduct,
    deleteProduct,
    addCategory,
    updateCategory,
    deleteCategory,
    setProducts,
  };
}

// ============================================================
// 2. useSales Hook (Sales, Orders, Tickets from Firestore + IndexedDB)
// ============================================================
export interface UnifiedSaleRow {
  id: string;
  type: 'TPV' | 'Online';
  date: string;
  itemsCount: number;
  items: { name: string; quantity: number; price: number; size: string; color: string }[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  status: string;
  staffOrCustomer: string;
  ticketId?: string;
}

export function useSales() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [localSales, localOrders, localTickets] = await Promise.all([
        salesDB.getAll(),
        ordersDB.getAll(),
        ticketsDB.getAll(),
      ]);

      let mergedSales = localSales;
      let mergedOrders = localOrders;
      let mergedTickets = localTickets;

      try {
        const [remoteSales, remoteOrders, remoteTickets] = await Promise.all([
          fetchCollection<Sale>(COLLECTIONS.sales),
          fetchCollection<Order>(COLLECTIONS.orders),
          fetchCollection<Ticket>(COLLECTIONS.tickets),
        ]);

        mergedSales = mergeById(localSales, remoteSales, (s) => s.id);
        mergedOrders = mergeById(localOrders, remoteOrders, (o) => o.id);
        mergedTickets = mergeById(localTickets, remoteTickets, (t) => t.id);

        // Cache remote records locally in IndexedDB
        await Promise.allSettled([
          ...remoteSales.map((s) => salesDB.put(s)),
          ...remoteOrders.map((o) => ordersDB.put(o)),
          ...remoteTickets.map((t) => ticketsDB.put(t)),
        ]);
      } catch (fbErr) {
        console.warn('[useSales] Firestore fetch failed, using IndexedDB cache:', fbErr);
      }

      setSales(
        mergedSales
          .filter((sale) => !DEMO_SALE_IDS.has(sale.id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setOrders(mergedOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setTickets(
        mergedTickets
          .filter((ticket) => !DEMO_TICKET_IDS.has(ticket.id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch (err) {
      console.error('[useSales] Error loading sales:', err);
      setError('No se pudieron cargar las ventas guardadas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const unsubSales = subscribeCollection<Sale>(COLLECTIONS.sales, (remoteSales) => {
      setSales((prev) =>
        mergeById(prev, remoteSales, (s) => s.id)
          .filter((sale) => !DEMO_SALE_IDS.has(sale.id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    });
    const unsubOrders = subscribeCollection<Order>(COLLECTIONS.orders, (remoteOrders) => {
      setOrders((prev) =>
        mergeById(prev, remoteOrders, (o) => o.id).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        )
      );
    });
    const unsubTickets = subscribeCollection<Ticket>(COLLECTIONS.tickets, (remoteTickets) => {
      setTickets((prev) =>
        mergeById(prev, remoteTickets, (t) => t.id)
          .filter((ticket) => !DEMO_TICKET_IDS.has(ticket.id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    });

    const unsubCrossTab = subscribeCrossTabSync((msg) => {
      if (msg.type === 'sales:updated') {
        void refresh();
      }
    });

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };

    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      unsubCrossTab();
      unsubSales();
      unsubOrders();
      unsubTickets();
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  const unifiedSales: UnifiedSaleRow[] = [
    ...sales.map((s) => ({
      id: s.id,
      type: 'TPV' as const,
      date: s.createdAt,
      itemsCount: s.items.reduce((acc, i) => acc + i.quantity, 0),
      items: s.items,
      subtotal: s.subtotal,
      tax: s.tax,
      discount: s.discount,
      total: s.total,
      paymentMethod: s.paymentMethod,
      status: 'Completada',
      staffOrCustomer: s.staffId,
      ticketId: s.ticketId,
    })),
    ...orders.map((o) => ({
      id: o.id,
      type: 'Online' as const,
      date: o.createdAt,
      itemsCount: o.items.reduce((acc, i) => acc + i.quantity, 0),
      items: o.items,
      subtotal: o.subtotal,
      tax: o.tax,
      discount: 0,
      total: o.total,
      paymentMethod: o.paymentMethod,
      status: o.status,
      staffOrCustomer: o.shippingAddress?.fullName ?? o.customerId ?? 'Cliente Online',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return {
    sales,
    orders,
    tickets,
    unifiedSales,
    loading,
    error,
    refresh,
  };
}

// ============================================================
// 3. useInventory Hook
// ============================================================
export interface InventoryRow {
  productId: string;
  productName: string;
  categoryId: string;
  variantId: string;
  size: string;
  color: string;
  colorHex?: string;
  sku: string;
  stock: number;
  minStock: number;
  lastUpdated: string;
}

export function useInventory() {
  const { products } = useProducts();
  const [inventoryMap, setInventoryMap] = useState<Record<string, InventoryItem>>({});
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const dbItems = await inventoryDB.getAll();
      const map: Record<string, InventoryItem> = {};
      for (const item of dbItems) {
        map[item.variantId] = item;
      }

      try {
        const remoteItems = await seedMissingInventoryFromProducts(products);
        for (const item of remoteItems) {
          map[item.variantId] = item;
          await inventoryDB.put(item);
        }
        setSyncError(null);
      } catch (fbErr) {
        console.warn('[useInventory] Firestore sync skipped:', fbErr);
        setSyncError(getInventorySyncErrorMessage(fbErr));
      }

      setInventoryMap(map);
    } catch (err) {
      console.error('[useInventory] Error loading inventory:', err);
      setSyncError('No se pudo cargar el inventario local.');
    } finally {
      setLoading(false);
    }
  }, [products]);

  useEffect(() => {
    void loadInventory();
    const unsubCrossTab = subscribeCrossTabSync((msg) => {
      if (msg.type === 'inventory:updated') {
        setInventoryMap((prev) => {
          const next = { ...prev };
          for (const item of msg.items) {
            next[item.variantId] = item;
          }
          return next;
        });
      }
    });
    const unsubscribe = subscribeInventory(
      (remoteItems) => {
        if (remoteItems.length === 0) return;
        setSyncError(null);
        setInventoryMap((prev) => {
          const next = { ...prev };
          for (const item of remoteItems) {
            next[item.variantId] = item;
          }
          return next;
        });
      },
      (err) => {
        console.error('[useInventory] Firestore subscription error:', err);
        setSyncError(getInventorySyncErrorMessage(err));
      }
    );
    return () => {
      unsubCrossTab();
      unsubscribe();
    };
  }, [loadInventory]);

  const rows: InventoryRow[] = products.flatMap((p) =>
    p.variants.map((v) => {
      const dbItem = inventoryMap[v.id];
      return {
        productId: p.id,
        productName: p.name,
        categoryId: p.categoryId,
        variantId: v.id,
        size: v.size,
        color: v.color,
        colorHex: v.colorHex,
        sku: v.sku,
        stock: dbItem ? dbItem.stock : v.stock,
        minStock: dbItem ? dbItem.minStock : 5,
        lastUpdated: dbItem ? dbItem.lastUpdated : p.updatedAt,
      };
    })
  );

  const updateStock = useCallback(
    async (productId: string, variantId: string, newStock: number) => {
      const safeStock = Math.max(0, newStock);
      const now = new Date().toISOString();

      // Confirm the shared stock update before updating local caches.
      const targetProd = products.find((p) => p.id === productId);
      const targetVar = targetProd?.variants.find((v) => v.id === variantId);
      const existing = inventoryMap[variantId];
      const item: InventoryItem = {
        productId,
        variantId,
        sku: targetVar?.sku ?? existing?.sku ?? variantId,
        stock: safeStock,
        minStock: existing?.minStock ?? 5,
        location: existing?.location ?? 'Tienda Principal',
        lastUpdated: now,
      };
      const syncStatus = await upsertInventoryItem(item);
      await inventoryDB.put(item);
      setSyncError(null);
      setInventoryMap((prev) => ({ ...prev, [variantId]: item }));
      useCatalogStore.setState((state) => ({
        inventoryMap: { ...state.inventoryMap, [variantId]: item },
      }));
      broadcastInventoryUpdate([item]);
      return syncStatus;
    },
    [products, inventoryMap]
  );

  return {
    products,
    rows,
    loading,
    updateStock,
    refresh: loadInventory,
    syncError,
  };
}

// ============================================================
// 4. useConfig Hook
// ============================================================
export function useConfig() {
  const [config, setConfig] = useState<ExtendedStoreConfig>(DEFAULT_EXTENDED_CONFIG);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const dbCfg = await configDB.get();
        const extRaw = localStorage.getItem(LS_EXTENDED_CONFIG);
        const extParsed = extRaw ? (JSON.parse(extRaw) as Partial<ExtendedStoreConfig>) : {};
        let remoteCfg: Partial<ExtendedStoreConfig> | null = null;
        try {
          remoteCfg = await fetchDocument<ExtendedStoreConfig>(COLLECTIONS.config, 'store');
        } catch (fbErr) {
          console.warn('[useConfig] Firestore load skipped:', fbErr);
        }

        if (mounted) {
          setConfig({
            ...DEFAULT_EXTENDED_CONFIG,
            ...(dbCfg ?? {}),
            ...extParsed,
            ...(remoteCfg ?? {}),
          });
        }
      } catch (err) {
        console.error('[useConfig] Error loading config:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const saveConfig = useCallback(async (next: ExtendedStoreConfig) => {
    setConfig(next);
    const baseConfig: StoreConfig = {
      storeName: next.storeName,
      storeAddress: next.storeAddress,
      storePhone: next.storePhone,
      storeEmail: next.storeEmail,
      currency: next.currency,
      taxRate: next.taxRate,
      logoUrl: next.logoUrl,
      primaryColor: next.primaryColor,
      language: next.language,
    };
    await configDB.set(baseConfig);
    localStorage.setItem(LS_EXTENDED_CONFIG, JSON.stringify(next));

    try {
      return await upsertDocument(COLLECTIONS.config, 'store', next);
    } catch (fbErr) {
      console.error('[useConfig] Failed to save config to Firestore:', fbErr);
      throw fbErr;
    }
  }, []);

  return { config, loading, saveConfig };
}

// ============================================================
// 5. usePromotions Hook
// ============================================================
export function usePromotions() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);

  useEffect(() => {
    return subscribeCollection<Promotion>(
      COLLECTIONS.promotions,
      (remote) => {
        const actual = remote.filter((promotion) =>
          !['promo-1', 'promo-2', 'promo-3'].includes(promotion.id)
        );
        setPromotions(actual);
        localStorage.setItem(LS_PROMOTIONS, JSON.stringify(actual));
      },
      (err) => console.error('[usePromotions] Firestore subscription failed:', err)
    );
  }, []);

  const persist = (next: Promotion[]) => {
    setPromotions(next);
    localStorage.setItem(LS_PROMOTIONS, JSON.stringify(next));
  };

  const addPromotion = (promo: Omit<Promotion, 'id'>) => {
    const newPromo: Promotion = { ...promo, id: `promo-${Date.now()}` };
    persist([newPromo, ...promotions]);
    void upsertDocument(COLLECTIONS.promotions, newPromo.id, newPromo).catch(console.warn);
  };

  const updatePromotion = (id: string, updates: Partial<Promotion>) => {
    let updatedPromo: Promotion | undefined;
    const next = promotions.map((p) => {
      if (p.id !== id) return p;
      updatedPromo = { ...p, ...updates };
      return updatedPromo;
    });
    persist(next);
    if (updatedPromo) {
      void upsertDocument(COLLECTIONS.promotions, id, updatedPromo).catch(console.warn);
    }
  };

  const deletePromotion = (id: string) => {
    persist(promotions.filter((p) => p.id !== id));
    void removeDocument(COLLECTIONS.promotions, id).catch(console.warn);
  };

  const toggleActive = (id: string) => {
    let toggled: Promotion | undefined;
    const next = promotions.map((p) => {
      if (p.id !== id) return p;
      toggled = { ...p, active: !p.active };
      return toggled;
    });
    persist(next);
    if (toggled) {
      void upsertDocument(COLLECTIONS.promotions, id, toggled).catch(console.warn);
    }
  };

  return { promotions, addPromotion, updatePromotion, deletePromotion, toggleActive };
}

// ============================================================
// 6. useUsers Hook
// ============================================================
export function useUsers() {
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    return subscribeCollection<User>(
      COLLECTIONS.users,
      (remote) => {
        const actual = remote.filter((user) => user.role === 'staff' || user.role === 'admin');
        setUsers(actual);
      },
      (err) => console.error('[useUsers] Firestore subscription failed:', err)
    );
  }, []);

  const addUser = async (data: { name: string; email: string; password: string }) => {
    const createStaffAccount = httpsCallable<
      typeof data,
      User
    >(functions, 'createStaffAccount');
    const result = await createStaffAccount(data);
    setUsers((current) => [result.data, ...current.filter((user) => user.id !== result.data.id)]);
    return result.data;
  };

  const setUserActive = async (userId: string, active: boolean) => {
    const setStaffAccountActive = httpsCallable<
      { userId: string; active: boolean },
      { userId: string; active: boolean }
    >(functions, 'setStaffAccountActive');
    await setStaffAccountActive({ userId, active });
    setUsers((current) =>
      current.map((user) => (user.id === userId ? { ...user, active } : user))
    );
  };

  return { users, addUser, setUserActive };
}
