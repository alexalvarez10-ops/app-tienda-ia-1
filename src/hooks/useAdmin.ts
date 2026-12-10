import { useState, useEffect, useCallback } from 'react';
import { salesDB, ordersDB, ticketsDB, inventoryDB, configDB } from '@/lib/db/indexedDB';
import { useCatalogStore } from '@/store/catalogStore';
import {
  COLLECTIONS,
  ensureCollectionSeeded,
  fetchCollection,
  fetchDocument,
  mergeById,
  removeDocument,
  subscribeCollection,
  upsertDocument,
} from '@/lib/firebase/firestore';
import {
  getInventorySyncErrorMessage,
  fetchInventory,
  subscribeInventory,
  upsertInventoryItem,
} from '@/lib/firebase/inventory';
import {
  broadcastInventoryUpdate,
  subscribeCrossTabSync,
} from '@/lib/sync/broadcastSync';
import type {
  Sale,
  Order,
  Ticket,
  InventoryItem,
  StoreConfig,
  User,
  UserRole,
  PaymentMethod,
} from '@/types';

// ============================================================
// LocalStorage keys for demo persistence / local cache
// ============================================================
const LS_PROMOTIONS = 'fs_admin_promotions';
const LS_USERS = 'fs_admin_users';
const LS_EXTENDED_CONFIG = 'fs_admin_extended_config';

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
  storeName: 'FASHION STORE',
  razonSocial: 'Fashion Store Demo, S.L.',
  nif: 'B-00000000 (DEMOSTRACIÓN)',
  storeAddress: 'Calle Gran Vía 42',
  postalCode: '28013',
  city: 'Madrid',
  province: 'Madrid',
  country: 'España',
  storePhone: '+34 910 000 000',
  storeEmail: 'contacto@fashionstore-demo.es',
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

const SEED_PROMOTIONS: Promotion[] = [
  {
    id: 'promo-1',
    code: 'BIENVENIDO10',
    type: 'percentage',
    amount: 10,
    expiry: '2026-12-31',
    active: true,
    description: '10% de descuento en tu primera compra',
    minPurchase: 30,
  },
  {
    id: 'promo-2',
    code: 'REBAJAS20',
    type: 'percentage',
    amount: 20,
    expiry: '2026-08-31',
    active: true,
    description: '20% de descuento en colección de temporada',
    minPurchase: 60,
  },
  {
    id: 'promo-3',
    code: 'ENVIO15',
    type: 'fixed',
    amount: 15,
    expiry: '2026-06-30',
    active: false,
    description: '15€ de descuento en pedidos superiores a 100€',
    minPurchase: 100,
  },
];

const SEED_USERS: User[] = [
  {
    id: 'usr-1',
    name: 'Admin Demo',
    email: 'admin@demo.com',
    role: 'admin',
    createdAt: '2025-01-10T09:00:00Z',
  },
  {
    id: 'usr-2',
    name: 'Laura Martínez',
    email: 'laura.staff@fashionstore.es',
    role: 'staff',
    createdAt: '2025-02-14T10:30:00Z',
  },
  {
    id: 'usr-3',
    name: 'Carlos Gómez',
    email: 'carlos.tpv@fashionstore.es',
    role: 'staff',
    createdAt: '2025-03-01T11:15:00Z',
  },
  {
    id: 'usr-4',
    name: 'Sofía Navarro',
    email: 'sofia.cliente@gmail.com',
    role: 'customer',
    createdAt: '2025-04-20T16:45:00Z',
  },
];

function buildSeedSales(): Sale[] {
  const now = new Date();
  const daysAgo = (d: number, hour = 12) => {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - d);
    dt.setHours(hour, 25, 0, 0);
    return dt.toISOString();
  };

  return [
    {
      id: 'SALE-1001',
      items: [
        { productId: 'prod-001', variantId: 'v-001-2', name: 'Blazer Estructurado Negro', price: 89.95, quantity: 1, size: 'S', color: 'Negro' },
        { productId: 'prod-004', variantId: 'v-004-1', name: 'Camiseta Básica Blanca', price: 19.95, quantity: 2, size: 'S', color: 'Blanco' },
      ],
      subtotal: 107.31,
      tax: 22.54,
      discount: 0,
      total: 129.85,
      paymentMethod: 'card',
      staffId: 'usr-2',
      createdAt: daysAgo(0, 11),
      ticketId: 'TKT-1001',
    },
    {
      id: 'SALE-1002',
      items: [
        { productId: 'prod-002', variantId: 'v-002-2', name: 'Vestido Midi Floral', price: 49.95, quantity: 1, size: 'S', color: 'Floral Rosa' },
      ],
      subtotal: 41.28,
      tax: 8.67,
      discount: 0,
      total: 49.95,
      paymentMethod: 'cash',
      cashGiven: 50,
      changeGiven: 0.05,
      staffId: 'usr-3',
      createdAt: daysAgo(0, 13),
      ticketId: 'TKT-1002',
    },
    {
      id: 'SALE-1003',
      items: [
        { productId: 'prod-003', variantId: 'v-003-2', name: 'Jeans Slim Fit Azul Oscuro', price: 29.95, quantity: 2, size: '30', color: 'Azul Oscuro' },
      ],
      subtotal: 49.50,
      tax: 10.40,
      discount: 0,
      total: 59.90,
      paymentMethod: 'bizum',
      staffId: 'usr-2',
      createdAt: daysAgo(1, 17),
      ticketId: 'TKT-1003',
    },
    {
      id: 'SALE-1004',
      items: [
        { productId: 'prod-001', variantId: 'v-001-3', name: 'Blazer Estructurado Negro', price: 89.95, quantity: 1, size: 'M', color: 'Negro' },
      ],
      subtotal: 74.34,
      tax: 15.61,
      discount: 0,
      total: 89.95,
      paymentMethod: 'card',
      staffId: 'usr-1',
      createdAt: daysAgo(2, 16),
      ticketId: 'TKT-1004',
    },
    {
      id: 'SALE-1005',
      items: [
        { productId: 'prod-004', variantId: 'v-004-1', name: 'Camiseta Básica Blanca', price: 19.95, quantity: 3, size: 'S', color: 'Blanco' },
        { productId: 'prod-002', variantId: 'v-002-3', name: 'Vestido Midi Floral', price: 49.95, quantity: 1, size: 'M', color: 'Floral Rosa' },
      ],
      subtotal: 90.74,
      tax: 19.06,
      discount: 0,
      total: 109.80,
      paymentMethod: 'card',
      staffId: 'usr-3',
      createdAt: daysAgo(3, 18),
      ticketId: 'TKT-1005',
    },
    {
      id: 'SALE-1006',
      items: [
        { productId: 'prod-003', variantId: 'v-003-3', name: 'Jeans Slim Fit Azul Oscuro', price: 29.95, quantity: 1, size: '32', color: 'Azul Oscuro' },
      ],
      subtotal: 24.75,
      tax: 5.20,
      discount: 0,
      total: 29.95,
      paymentMethod: 'cash',
      cashGiven: 30,
      changeGiven: 0.05,
      staffId: 'usr-2',
      createdAt: daysAgo(5, 12),
      ticketId: 'TKT-1006',
    },
  ];
}

function buildTicketsFromSales(sales: Sale[]): Ticket[] {
  return sales.map((s, idx) => ({
    id: s.ticketId || `TKT-${1001 + idx}`,
    saleId: s.id,
    lines: s.items.map((item) => ({
      description: `${item.name} (${item.size}/${item.color})`,
      quantity: item.quantity,
      unitPrice: item.price,
      total: Number((item.price * item.quantity).toFixed(2)),
    })),
    subtotal: s.subtotal,
    tax: s.tax,
    total: s.total,
    paymentMethod: s.paymentMethod,
    cashGiven: s.cashGiven,
    changeGiven: s.changeGiven,
    staffName: s.staffId === 'usr-1' ? 'Admin Demo' : s.staffId === 'usr-2' ? 'Laura Martínez' : 'Carlos Gómez',
    storeName: 'FASHION STORE',
    storeAddress: 'Calle Gran Vía 42, 28013 Madrid',
    createdAt: s.createdAt,
    printed: true,
  }));
}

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
      const demoSaleIds = new Set(buildSeedSales().map((sale) => sale.id));
      const demoTicketIds = new Set(
        buildTicketsFromSales(buildSeedSales()).map((ticket) => ticket.id)
      );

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

      const filteredSales = mergedSales.filter((sale) => !demoSaleIds.has(sale.id));
      const filteredTickets = mergedTickets.filter((ticket) => !demoTicketIds.has(ticket.id));

      setSales(filteredSales.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setOrders(mergedOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setTickets(filteredTickets.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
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
    const demoSaleIds = new Set(buildSeedSales().map((sale) => sale.id));
    const demoTicketIds = new Set(
      buildTicketsFromSales(buildSeedSales()).map((ticket) => ticket.id)
    );

    const unsubSales = subscribeCollection<Sale>(COLLECTIONS.sales, (remoteSales) => {
      setSales((prev) =>
        mergeById(prev, remoteSales, (s) => s.id)
          .filter((sale) => !demoSaleIds.has(sale.id))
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
          .filter((ticket) => !demoTicketIds.has(ticket.id))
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
        const remoteItems = await fetchInventory();
        for (const item of remoteItems) {
          map[item.variantId] = item;
          await inventoryDB.put(item);
        }
        setSyncError(null);
      } catch (fbErr) {
        console.warn('[useInventory] Realtime Database sync skipped:', fbErr);
        setSyncError(getInventorySyncErrorMessage(fbErr));
      }

      setInventoryMap(map);
    } catch (err) {
      console.error('[useInventory] Error loading inventory:', err);
      setSyncError('No se pudo cargar el inventario local.');
    } finally {
      setLoading(false);
    }
  }, []);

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
        console.error('[useInventory] Realtime Database subscription error:', err);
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
      await upsertInventoryItem(item);
      await inventoryDB.put(item);
      setSyncError(null);
      setInventoryMap((prev) => ({ ...prev, [variantId]: item }));
      useCatalogStore.setState((state) => ({
        inventoryMap: { ...state.inventoryMap, [variantId]: item },
      }));
      broadcastInventoryUpdate([item]);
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
      await upsertDocument(COLLECTIONS.config, 'store', next);
    } catch (fbErr) {
      console.warn('[useConfig] Failed to save config to Firestore:', fbErr);
    }
  }, []);

  return { config, loading, saveConfig };
}

// ============================================================
// 5. usePromotions Hook
// ============================================================
export function usePromotions() {
  const [promotions, setPromotions] = useState<Promotion[]>(() => {
    try {
      const saved = localStorage.getItem(LS_PROMOTIONS);
      return saved ? (JSON.parse(saved) as Promotion[]) : SEED_PROMOTIONS;
    } catch {
      return SEED_PROMOTIONS;
    }
  });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        await ensureCollectionSeeded(COLLECTIONS.promotions, SEED_PROMOTIONS, (p) => p.id);
        unsub = subscribeCollection<Promotion>(COLLECTIONS.promotions, (remote) => {
          if (remote.length > 0) {
            setPromotions(remote);
            localStorage.setItem(LS_PROMOTIONS, JSON.stringify(remote));
          }
        });
      } catch (err) {
        console.warn('[usePromotions] Firestore sync skipped:', err);
      }
    })();
    return () => unsub?.();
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
  const [users, setUsers] = useState<User[]>(() => {
    try {
      const saved = localStorage.getItem(LS_USERS);
      return saved ? (JSON.parse(saved) as User[]) : SEED_USERS;
    } catch {
      return SEED_USERS;
    }
  });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        await ensureCollectionSeeded(COLLECTIONS.users, SEED_USERS, (u) => u.id);
        unsub = subscribeCollection<User>(COLLECTIONS.users, (remote) => {
          if (remote.length > 0) {
            setUsers(remote);
            localStorage.setItem(LS_USERS, JSON.stringify(remote));
          }
        });
      } catch (err) {
        console.warn('[useUsers] Firestore sync skipped:', err);
      }
    })();
    return () => unsub?.();
  }, []);

  const persist = (next: User[]) => {
    setUsers(next);
    localStorage.setItem(LS_USERS, JSON.stringify(next));
  };

  const addUser = (data: { name: string; email: string; role: UserRole }) => {
    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: data.name,
      email: data.email,
      role: data.role,
      createdAt: new Date().toISOString(),
    };
    persist([newUser, ...users]);
    void upsertDocument(COLLECTIONS.users, newUser.id, newUser).catch(console.warn);
  };

  const updateUserRole = (id: string, role: UserRole) => {
    let updatedUser: User | undefined;
    const next = users.map((u) => {
      if (u.id !== id) return u;
      updatedUser = { ...u, role };
      return updatedUser;
    });
    persist(next);
    if (updatedUser) {
      void upsertDocument(COLLECTIONS.users, id, updatedUser).catch(console.warn);
    }
  };

  const deleteUser = (id: string) => {
    persist(users.filter((u) => u.id !== id));
    void removeDocument(COLLECTIONS.users, id).catch(console.warn);
  };

  return { users, addUser, updateUserRole, deleteUser };
}
