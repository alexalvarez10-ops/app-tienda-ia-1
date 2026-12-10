import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type {
  Product,
  Sale,
  Ticket,
  PaymentMethod,
  StoreConfig,
} from '@/types';
import {
  salesDB,
  ticketsDB,
  inventoryDB,
  configDB,
} from '@/lib/db/indexedDB';
import { trackEvent } from '@/lib/firebase/client';
import {
  COLLECTIONS,
  fetchCollection,
  fetchDocument,
  upsertDocument,
} from '@/lib/firebase/firestore';
import {
  InsufficientStockError,
  commitTPVSaleTransaction,
  seedMissingInventoryFromProducts,
  subscribeInventory,
  type StockCheckItem,
} from '@/lib/firebase/inventory';
import {
  broadcastInventoryUpdate,
  broadcastSalesUpdate,
  subscribeCrossTabSync,
} from '@/lib/sync/broadcastSync';
import { useCatalogStore } from '@/store/catalogStore';
import type { InventoryItem } from '@/types';

const TAX_RATE = 0.21;

export interface TpvSaleItem {
  id: string; // `${productId}-${variantId}`
  productId: string;
  variantId: string;
  name: string;
  image: string;
  price: number; // PVP IVA included
  size: string;
  color: string;
  colorHex?: string;
  sku: string;
  quantity: number;
  maxStock: number;
}

interface DiscountRule {
  type: 'percent' | 'fixed';
  value: number;
  label: string;
}

const DEMO_DISCOUNT_CODES: Record<string, DiscountRule> = {
  PROMO10: { type: 'percent', value: 10, label: '10% dto.' },
  WELCOME10: { type: 'percent', value: 10, label: '10% dto.' },
  ESTUDIANTE: { type: 'percent', value: 15, label: '15% dto.' },
  VIP20: { type: 'percent', value: 20, label: '20% dto.' },
  DESCUENTO5: { type: 'fixed', value: 5, label: '5,00 € dto.' },
};

interface TPVStore {
  saleItems: TpvSaleItem[];
  paymentMethod: PaymentMethod;
  cashGiven: number;
  discountCode: string;
  discountLabel: string;
  discountPercent: number;
  discountFixed: number;
  discountAmount: number;
  discountError: string | null;

  // Computed financials
  grossTotal: number;
  subtotal: number; // Base imponible (sin IVA)
  iva: number;      // IVA 21%
  total: number;    // Total PVP con descuento
  change: number;

  // Inventory cache (variantId -> stock)
  inventoryMap: Record<string, number>;
  inventoryLoaded: boolean;
  inventorySynced: boolean;
  syncStatusMessage: string | null;

  // Sale completion state
  lastSale: Sale | null;
  lastTicket: Ticket | null;
  isProcessing: boolean;

  // Actions
  loadInventory: () => Promise<void>;
  startInventorySync: () => () => void;
  getVariantStock: (productId: string, variantId: string, fallbackStock: number) => number;
  addItem: (product: Product, size: string, color: string, qty?: number) => { ok: boolean; error?: string };
  updateQty: (itemId: string, qty: number) => { ok: boolean; error?: string };
  removeItem: (itemId: string) => void;
  clearSale: () => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setCashGiven: (amount: number) => void;
  applyDiscountCode: (code: string) => boolean;
  clearDiscount: () => void;
  completeSale: (staffId: string, staffName: string) => Promise<{ sale: Sale; ticket: Ticket }>;
  resetLastSale: () => void;
}

function recompute(
  saleItems: TpvSaleItem[],
  discountPercent: number,
  discountFixed: number,
  cashGiven: number
) {
  const grossTotal = parseFloat(
    saleItems.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2)
  );

  let discountAmount = 0;
  if (grossTotal > 0) {
    if (discountPercent > 0) {
      discountAmount = parseFloat(((grossTotal * discountPercent) / 100).toFixed(2));
    } else if (discountFixed > 0) {
      discountAmount = parseFloat(Math.min(grossTotal, discountFixed).toFixed(2));
    }
  }

  const total = parseFloat(Math.max(0, grossTotal - discountAmount).toFixed(2));
  const subtotal = parseFloat((total / (1 + TAX_RATE)).toFixed(2));
  const iva = parseFloat((total - subtotal).toFixed(2));
  const change = parseFloat(Math.max(0, cashGiven - total).toFixed(2));

  return {
    grossTotal,
    discountAmount,
    subtotal,
    iva,
    total,
    change,
  };
}

const DEFAULT_STORE_CONFIG: StoreConfig = {
  storeName: 'FASHION STORE',
  storeAddress: 'Calle Gran Vía, 42 — 28013 Madrid',
  storePhone: '+34 910 000 000',
  storeEmail: 'tpv@fashionstore.demo',
  currency: 'EUR',
  taxRate: TAX_RATE,
  primaryColor: '#000000',
  language: 'es',
};

export const useTPVStore = create<TPVStore>((set, get) => ({
  saleItems: [],
  paymentMethod: 'cash',
  cashGiven: 0,
  discountCode: '',
  discountLabel: '',
  discountPercent: 0,
  discountFixed: 0,
  discountAmount: 0,
  discountError: null,

  grossTotal: 0,
  subtotal: 0,
  iva: 0,
  total: 0,
  change: 0,

  inventoryMap: {},
  inventoryLoaded: false,
  inventorySynced: false,
  syncStatusMessage: null,

  lastSale: null,
  lastTicket: null,
  isProcessing: false,

  loadInventory: async () => {
    try {
      const items = await inventoryDB.getAll();
      const map: Record<string, number> = {};
      for (const item of items) {
        map[item.variantId] = item.stock;
      }
      set({ inventoryMap: map, inventoryLoaded: true });

      // Ensure Firestore has all product variants and sync latest inventory
      try {
        await seedMissingInventoryFromProducts(useCatalogStore.getState().products);
        const remoteItems = await fetchCollection<InventoryItem>(COLLECTIONS.inventory);
        const mergedMap = { ...map };
        for (const remote of remoteItems) {
          mergedMap[remote.variantId] = remote.stock;
          await inventoryDB.put(remote);
        }
        set({
          inventoryMap: mergedMap,
          inventorySynced: true,
          syncStatusMessage: null,
        });
      } catch (fbErr) {
        const code = (fbErr as { code?: string })?.code ?? '';
        const msg =
          code === 'not-found'
            ? 'Crea la base Cloud Firestore en Firebase Console para sincronizar entre dispositivos'
            : code === 'permission-denied'
            ? 'Permisos de Firestore denegados; revisa las reglas de seguridad'
            : 'Sin conexión con Firestore; usando sincronización local';
        console.warn('[TPVStore] Firestore inventory sync skipped:', fbErr);
        set({ inventorySynced: false, syncStatusMessage: msg });
      }
    } catch (err) {
      console.error('[TPVStore] Error loading inventory from IndexedDB:', err);
      set({ inventoryLoaded: true });
    }
  },

  startInventorySync: () => {
    void get().loadInventory();

    const applyInventoryItems = (items: InventoryItem[], fromServer: boolean) => {
      if (items.length === 0) return;

      const nextMap: Record<string, number> = { ...get().inventoryMap };
      for (const item of items) {
        nextMap[item.variantId] = item.stock;
        void inventoryDB.put(item).catch(() => {});
      }

      // Keep maxStock of active saleItems synchronized with shared stock
      const updatedSaleItems = get().saleItems.map((si) =>
        si.variantId in nextMap
          ? { ...si, maxStock: nextMap[si.variantId] }
          : si
      );

      set((state) => ({
        inventoryMap: nextMap,
        inventoryLoaded: true,
        inventorySynced: fromServer ? true : state.inventorySynced,
        syncStatusMessage: fromServer ? null : state.syncStatusMessage,
        saleItems: updatedSaleItems,
      }));
    };

    const unsubCrossTab = subscribeCrossTabSync((msg) => {
      if (msg.type === 'inventory:updated') {
        applyInventoryItems(msg.items, false);
      }
    });

    const unsubFirestore = subscribeInventory(
      (remoteItems, meta) => {
        if (remoteItems.length === 0) {
          if (!meta.fromCache) {
            set({ inventorySynced: true, syncStatusMessage: null });
          }
          return;
        }
        applyInventoryItems(remoteItems, !meta.fromCache);
      },
      (err) => {
        const code = (err as { code?: string })?.code ?? '';
        const msg =
          code === 'not-found'
            ? 'Crea la base Cloud Firestore en Firebase Console para sincronizar entre dispositivos'
            : code === 'permission-denied'
            ? 'Permisos de Firestore denegados; revisa las reglas de seguridad'
            : 'Sin conexión con Firestore; usando sincronización local';
        console.warn('[TPVStore] Real-time inventory subscription error:', err);
        set({ inventorySynced: false, syncStatusMessage: msg });
      }
    );

    return () => {
      unsubCrossTab();
      unsubFirestore();
    };
  },

  getVariantStock: (_productId, variantId, fallbackStock) => {
    const { inventoryMap } = get();
    return variantId in inventoryMap ? inventoryMap[variantId] : fallbackStock;
  },

  addItem: (product, size, color, qty = 1) => {
    const variant = product.variants.find(
      (v) => v.size === size && v.color === color
    );
    if (!variant) {
      return { ok: false, error: 'Variante no encontrada' };
    }

    const availableStock = get().getVariantStock(product.id, variant.id, variant.stock);
    const itemId = `${product.id}-${variant.id}`;
    const existing = get().saleItems.find((i) => i.id === itemId);
    const desiredQty = (existing?.quantity ?? 0) + qty;

    if (availableStock <= 0) {
      return { ok: false, error: 'Sin stock disponible para esta variante' };
    }
    if (desiredQty > availableStock) {
      return {
        ok: false,
        error: `Stock máximo alcanzado (${availableStock} uds.)`,
      };
    }

    const effectivePrice =
      product.onSale && product.salePrice !== undefined
        ? product.salePrice
        : product.price;

    const updated = existing
      ? get().saleItems.map((i) =>
          i.id === itemId
            ? { ...i, quantity: desiredQty, maxStock: availableStock }
            : i
        )
      : [
          ...get().saleItems,
          {
            id: itemId,
            productId: product.id,
            variantId: variant.id,
            name: product.name,
            image: product.images[0] ?? '',
            price: effectivePrice,
            size: variant.size,
            color: variant.color,
            colorHex: variant.colorHex,
            sku: variant.sku,
            quantity: qty,
            maxStock: availableStock,
          },
        ];

    const computed = recompute(
      updated,
      get().discountPercent,
      get().discountFixed,
      get().cashGiven
    );

    set({ saleItems: updated, ...computed });
    return { ok: true };
  },

  updateQty: (itemId, qty) => {
    if (qty <= 0) {
      get().removeItem(itemId);
      return { ok: true };
    }

    const target = get().saleItems.find((i) => i.id === itemId);
    if (!target) return { ok: false, error: 'Producto no encontrado' };

    const availableStock = get().getVariantStock(
      target.productId,
      target.variantId,
      target.maxStock
    );

    if (qty > availableStock) {
      return {
        ok: false,
        error: `Solo hay ${availableStock} uds. disponibles`,
      };
    }

    const updated = get().saleItems.map((i) =>
      i.id === itemId ? { ...i, quantity: qty, maxStock: availableStock } : i
    );
    const computed = recompute(
      updated,
      get().discountPercent,
      get().discountFixed,
      get().cashGiven
    );

    set({ saleItems: updated, ...computed });
    return { ok: true };
  },

  removeItem: (itemId) => {
    const updated = get().saleItems.filter((i) => i.id !== itemId);
    const computed = recompute(
      updated,
      get().discountPercent,
      get().discountFixed,
      get().cashGiven
    );
    set({ saleItems: updated, ...computed });
  },

  clearSale: () => {
    set({
      saleItems: [],
      cashGiven: 0,
      discountCode: '',
      discountLabel: '',
      discountPercent: 0,
      discountFixed: 0,
      discountAmount: 0,
      discountError: null,
      grossTotal: 0,
      subtotal: 0,
      iva: 0,
      total: 0,
      change: 0,
    });
  },

  setPaymentMethod: (method) => {
    set({ paymentMethod: method });
  },

  setCashGiven: (amount) => {
    const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
    const computed = recompute(
      get().saleItems,
      get().discountPercent,
      get().discountFixed,
      safeAmount
    );
    set({ cashGiven: safeAmount, ...computed });
  },

  applyDiscountCode: (rawCode) => {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      get().clearDiscount();
      return false;
    }

    const rule = DEMO_DISCOUNT_CODES[normalized];
    if (!rule) {
      set({ discountError: 'Código no válido (prueba PROMO10, VIP20 o DESCUENTO5)' });
      return false;
    }

    const discountPercent = rule.type === 'percent' ? rule.value : 0;
    const discountFixed = rule.type === 'fixed' ? rule.value : 0;

    const computed = recompute(
      get().saleItems,
      discountPercent,
      discountFixed,
      get().cashGiven
    );

    set({
      discountCode: normalized,
      discountLabel: rule.label,
      discountPercent,
      discountFixed,
      discountError: null,
      ...computed,
    });
    return true;
  },

  clearDiscount: () => {
    const computed = recompute(get().saleItems, 0, 0, get().cashGiven);
    set({
      discountCode: '',
      discountLabel: '',
      discountPercent: 0,
      discountFixed: 0,
      discountError: null,
      ...computed,
    });
  },

  completeSale: async (staffId, staffName) => {
    const {
      saleItems,
      discountAmount,
      paymentMethod,
      cashGiven,
      subtotal,
      iva,
      total,
      change,
      inventoryMap,
    } = get();

    if (saleItems.length === 0) {
      throw new Error('No hay productos en la venta actual');
    }

    set({ isProcessing: true });

    try {
      const now = new Date();
      const nowIso = now.toISOString();
      const saleId = uuidv4();
      const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
      const shortCode = saleId.slice(0, 4).toUpperCase();
      const ticketId = `TPV-${dateStamp}-${shortCode}`;

      // 1. Load store config (Firestore -> IndexedDB -> fallback)
      let storedConfig = await configDB.get();
      try {
        const remoteConfig = await fetchDocument<StoreConfig>(COLLECTIONS.config, 'store');
        if (remoteConfig) {
          storedConfig = remoteConfig;
          await configDB.set(remoteConfig);
        }
      } catch {
        // Use local config fallback
      }
      const config = storedConfig ?? DEFAULT_STORE_CONFIG;

      // 2. Build Sale & Ticket
      const sale: Sale = {
        id: saleId,
        items: saleItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          name: i.name,
          price: i.price,
          quantity: i.quantity,
          size: i.size,
          color: i.color,
        })),
        subtotal,
        tax: iva,
        discount: discountAmount,
        total,
        paymentMethod,
        cashGiven: paymentMethod === 'cash' ? cashGiven : undefined,
        changeGiven: paymentMethod === 'cash' ? change : undefined,
        staffId,
        createdAt: nowIso,
        ticketId,
      };

      const ticket: Ticket = {
        id: ticketId,
        saleId,
        lines: saleItems.map((i) => ({
          description: `${i.name} (${i.size} / ${i.color})`,
          quantity: i.quantity,
          unitPrice: i.price,
          total: parseFloat((i.price * i.quantity).toFixed(2)),
        })),
        subtotal,
        tax: iva,
        total,
        paymentMethod,
        cashGiven: paymentMethod === 'cash' ? cashGiven : undefined,
        changeGiven: paymentMethod === 'cash' ? change : undefined,
        staffName,
        storeName: config.storeName,
        storeAddress: config.storeAddress,
        createdAt: nowIso,
        printed: false,
      };

      const stockCheckItems: StockCheckItem[] = saleItems.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        name: item.name,
        size: item.size,
        color: item.color,
        sku: item.sku,
        quantity: item.quantity,
        fallbackStock: item.maxStock,
      }));

      // 3. Atomic Firestore transaction across all TPVs (with offline fallback)
      const nextInventoryMap = { ...inventoryMap };
      let updatedInventoryItems: InventoryItem[] | null = null;

      try {
        updatedInventoryItems = await commitTPVSaleTransaction(stockCheckItems, sale, ticket);
      } catch (txErr) {
        if (txErr instanceof InsufficientStockError) {
          throw txErr;
        }
        const errCode = (txErr as { code?: string })?.code ?? '';
        const isOffline = !navigator.onLine || errCode === 'unavailable';
        if (!isOffline) {
          console.warn('[TPVStore] Firestore transaction failed, falling back to local:', txErr);
        }

        // Local IndexedDB stock check & update fallback
        for (const item of saleItems) {
          const invRecord = await inventoryDB.getByVariant(item.variantId);
          const currentStock = invRecord ? invRecord.stock : item.maxStock;
          if (currentStock < item.quantity) {
            throw new Error(
              `Stock insuficiente para ${item.name} (${item.size}/${item.color}). Disponible: ${currentStock}`
            );
          }
        }

        updatedInventoryItems = [];
        for (const item of saleItems) {
          const existingInv = await inventoryDB.getByVariant(item.variantId);
          const baseStock = existingInv ? existingInv.stock : item.maxStock;
          const newStock = Math.max(0, baseStock - item.quantity);
          const invItem: InventoryItem = {
            productId: item.productId,
            variantId: item.variantId,
            sku: existingInv?.sku ?? item.sku,
            stock: newStock,
            minStock: existingInv?.minStock ?? 5,
            location: existingInv?.location ?? 'Tienda Principal',
            lastUpdated: nowIso,
          };
          updatedInventoryItems.push(invItem);
          void upsertDocument(COLLECTIONS.inventory, item.variantId, invItem).catch(() => {});
        }
        void upsertDocument(COLLECTIONS.sales, sale.id, sale).catch(() => {});
        void upsertDocument(COLLECTIONS.tickets, ticket.id, ticket).catch(() => {});
      }

      // 4. Mirror Sale, Ticket & Inventory into IndexedDB + local state + cross-tab broadcast
      await salesDB.put(sale);
      await ticketsDB.put(ticket);
      for (const invItem of updatedInventoryItems) {
        await inventoryDB.put(invItem);
        nextInventoryMap[invItem.variantId] = invItem.stock;
      }

      // Sync same-tab catalogStore & instant cross-tab BroadcastChannel
      useCatalogStore.setState((state) => {
        const nextCatInv = { ...state.inventoryMap };
        for (const invItem of updatedInventoryItems) {
          nextCatInv[invItem.variantId] = invItem;
        }
        return { inventoryMap: nextCatInv };
      });
      broadcastInventoryUpdate(updatedInventoryItems);
      broadcastSalesUpdate();

      trackEvent('purchase', {
        transaction_id: sale.id,
        value: sale.total,
        currency: config.currency || 'EUR',
        payment_type: paymentMethod,
      });

      // 6. Clear current sale & store last completed sale/ticket
      set({
        inventoryMap: nextInventoryMap,
        lastSale: sale,
        lastTicket: ticket,
        saleItems: [],
        cashGiven: 0,
        discountCode: '',
        discountLabel: '',
        discountPercent: 0,
        discountFixed: 0,
        discountAmount: 0,
        discountError: null,
        grossTotal: 0,
        subtotal: 0,
        iva: 0,
        total: 0,
        change: 0,
        isProcessing: false,
      });

      return { sale, ticket };
    } catch (error) {
      set({ isProcessing: false });
      throw error;
    }
  },

  resetLastSale: () => set({ lastSale: null, lastTicket: null }),
}));
