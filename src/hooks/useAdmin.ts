import { useState, useEffect, useCallback } from 'react';
import { products as initialProducts, categories as initialCategories } from '@/data/mockData';
import { salesDB, ordersDB, ticketsDB, inventoryDB, configDB } from '@/lib/db/indexedDB';
import type {
  Product,
  Category,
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
// LocalStorage keys for demo persistence
// ============================================================
const LS_PRODUCTS = 'fs_admin_products';
const LS_CATEGORIES = 'fs_admin_categories';
const LS_PROMOTIONS = 'fs_admin_promotions';
const LS_USERS = 'fs_admin_users';
const LS_EXTENDED_CONFIG = 'fs_admin_extended_config';
const BROKEN_BLAZER_IMAGE = 'https://images.unsplash.com/photo-1594938298603-c8148c4b3f2d?w=800';
const BLAZER_IMAGES = [
  'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?w=800',
  'https://images.unsplash.com/photo-1551232864-3f0890e580d9?w=800',
];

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
// 1. useProducts Hook (Products + Categories CRUD)
// ============================================================
export function useProducts() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem(LS_PRODUCTS);
      if (!saved) return initialProducts;

      return (JSON.parse(saved) as Product[]).map((product) =>
        product.id === 'prod-001' && product.images.includes(BROKEN_BLAZER_IMAGE)
          ? { ...product, images: BLAZER_IMAGES }
          : product
      );
    } catch {
      return initialProducts;
    }
  });

  const [categories, setCategories] = useState<Category[]>(() => {
    try {
      const saved = localStorage.getItem(LS_CATEGORIES);
      return saved ? (JSON.parse(saved) as Category[]) : initialCategories;
    } catch {
      return initialCategories;
    }
  });

  const saveProducts = useCallback((next: Product[]) => {
    setProducts(next);
    try {
      localStorage.setItem(LS_PRODUCTS, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const saveCategories = useCallback((next: Category[]) => {
    setCategories(next);
    try {
      localStorage.setItem(LS_CATEGORIES, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const addProduct = useCallback(
    (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newProduct: Product = {
        ...product,
        id: `prod-${Date.now()}`,
        createdAt: now,
        updatedAt: now,
      };
      saveProducts([newProduct, ...products]);
      return newProduct;
    },
    [products, saveProducts]
  );

  const updateProduct = useCallback(
    (id: string, updates: Partial<Product>) => {
      const next = products.map((p) =>
        p.id === id ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p
      );
      saveProducts(next);
    },
    [products, saveProducts]
  );

  const deleteProduct = useCallback(
    (id: string) => {
      saveProducts(products.filter((p) => p.id !== id));
    },
    [products, saveProducts]
  );

  const addCategory = useCallback(
    (cat: Omit<Category, 'id' | 'order'>) => {
      const newCat: Category = {
        ...cat,
        id: `cat-${Date.now()}`,
        order: categories.length + 1,
      };
      saveCategories([...categories, newCat]);
      return newCat;
    },
    [categories, saveCategories]
  );

  const updateCategory = useCallback(
    (id: string, updates: Partial<Category>) => {
      saveCategories(categories.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    },
    [categories, saveCategories]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      saveCategories(categories.filter((c) => c.id !== id));
    },
    [categories, saveCategories]
  );

  return {
    products,
    categories,
    addProduct,
    updateProduct,
    deleteProduct,
    addCategory,
    updateCategory,
    deleteCategory,
    setProducts: saveProducts,
  };
}

// ============================================================
// 2. useSales Hook (Sales, Orders, Tickets from IndexedDB)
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
      const dbSales = (await salesDB.getAll()).filter((sale) => !demoSaleIds.has(sale.id));
      const dbOrders = await ordersDB.getAll();
      const dbTickets = (await ticketsDB.getAll()).filter(
        (ticket) => !demoTicketIds.has(ticket.id)
      );

      setSales(dbSales.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setOrders(dbOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setTickets(dbTickets.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (err) {
      console.error('[useSales] Error loading sales:', err);
      setError('No se pudieron cargar las ventas guardadas en este dispositivo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh();
      }
    };

    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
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
  const { products, setProducts } = useProducts();
  const [inventoryMap, setInventoryMap] = useState<Record<string, InventoryItem>>({});
  const [loading, setLoading] = useState(true);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const dbItems = await inventoryDB.getAll();
      const map: Record<string, InventoryItem> = {};
      for (const item of dbItems) {
        map[item.variantId] = item;
      }
      setInventoryMap(map);
    } catch (err) {
      console.error('[useInventory] Error loading inventory:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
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

      // Update product variant in localStorage
      const nextProducts = products.map((p) => {
        if (p.id !== productId) return p;
        return {
          ...p,
          updatedAt: now,
          variants: p.variants.map((v) =>
            v.id === variantId ? { ...v, stock: safeStock } : v
          ),
        };
      });
      setProducts(nextProducts);

      // Persist in IndexedDB inventory store
      const targetProd = products.find((p) => p.id === productId);
      const targetVar = targetProd?.variants.find((v) => v.id === variantId);
      const existing = inventoryMap[variantId];
      const item: InventoryItem = {
        productId,
        variantId,
        sku: targetVar?.sku ?? existing?.sku ?? variantId,
        stock: safeStock,
        minStock: existing?.minStock ?? 5,
        lastUpdated: now,
      };
      await inventoryDB.put(item);
      setInventoryMap((prev) => ({ ...prev, [variantId]: item }));
    },
    [products, setProducts, inventoryMap]
  );

  return {
    products,
    rows,
    loading,
    updateStock,
    refresh: loadInventory,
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
        if (mounted) {
          setConfig({
            ...DEFAULT_EXTENDED_CONFIG,
            ...(dbCfg ?? {}),
            ...extParsed,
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

  const persist = (next: Promotion[]) => {
    setPromotions(next);
    localStorage.setItem(LS_PROMOTIONS, JSON.stringify(next));
  };

  const addPromotion = (promo: Omit<Promotion, 'id'>) => {
    const newPromo: Promotion = { ...promo, id: `promo-${Date.now()}` };
    persist([newPromo, ...promotions]);
  };

  const updatePromotion = (id: string, updates: Partial<Promotion>) => {
    persist(promotions.map((p) => (p.id === id ? { ...p, ...updates } : p)));
  };

  const deletePromotion = (id: string) => {
    persist(promotions.filter((p) => p.id !== id));
  };

  const toggleActive = (id: string) => {
    persist(promotions.map((p) => (p.id === id ? { ...p, active: !p.active } : p)));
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
  };

  const updateUserRole = (id: string, role: UserRole) => {
    persist(users.map((u) => (u.id === id ? { ...u, role } : u)));
  };

  const deleteUser = (id: string) => {
    persist(users.filter((u) => u.id !== id));
  };

  return { users, addUser, updateUserRole, deleteUser };
}
