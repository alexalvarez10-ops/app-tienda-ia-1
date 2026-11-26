import { create } from 'zustand';
import type { CartItem } from '../types';
import { cartDB } from '../lib/db/indexedDB';

const TAX_RATE = 0.21; // IVA España

interface CartStore {
  items: CartItem[];
  isOpen: boolean;

  // Computed
  itemCount: number;
  subtotal: number;
  tax: number;
  total: number;

  // Actions
  addItem: (item: Omit<CartItem, 'id'> & { productId: string; variantId: string }) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  toggleCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  loadFromDB: () => Promise<void>;
}

function computeTotals(items: CartItem[]) {
  const subtotal = items.reduce((acc, i) => acc + i.price * i.quantity, 0);
  const tax = parseFloat((subtotal * TAX_RATE).toFixed(2));
  const total = parseFloat((subtotal + tax).toFixed(2));
  const itemCount = items.reduce((acc, i) => acc + i.quantity, 0);
  return { subtotal: parseFloat(subtotal.toFixed(2)), tax, total, itemCount };
}

export const useCartStore = create<CartStore>((set, get) => ({
  items: [],
  isOpen: false,
  itemCount: 0,
  subtotal: 0,
  tax: 0,
  total: 0,

  addItem: (newItem) => {
    const id = `${newItem.productId}-${newItem.variantId}`;
    const existing = get().items.find((i) => i.id === id);

    let updatedItems: CartItem[];
    if (existing) {
      updatedItems = get().items.map((i) =>
        i.id === id ? { ...i, quantity: i.quantity + (newItem.quantity ?? 1) } : i
      );
    } else {
      updatedItems = [...get().items, { ...newItem, id }];
    }

    const totals = computeTotals(updatedItems);
    set({ items: updatedItems, ...totals });

    // Persist to IndexedDB
    cartDB.put(updatedItems.find((i) => i.id === id)!).catch(console.error);
  },

  removeItem: (id) => {
    const updatedItems = get().items.filter((i) => i.id !== id);
    const totals = computeTotals(updatedItems);
    set({ items: updatedItems, ...totals });
    cartDB.delete(id).catch(console.error);
  },

  updateQuantity: (id, quantity) => {
    if (quantity <= 0) {
      get().removeItem(id);
      return;
    }
    const updatedItems = get().items.map((i) =>
      i.id === id ? { ...i, quantity } : i
    );
    const totals = computeTotals(updatedItems);
    set({ items: updatedItems, ...totals });
    cartDB.put(updatedItems.find((i) => i.id === id)!).catch(console.error);
  },

  clearCart: () => {
    set({ items: [], itemCount: 0, subtotal: 0, tax: 0, total: 0 });
    cartDB.clear().catch(console.error);
  },

  toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),
  openCart: () => set({ isOpen: true }),
  closeCart: () => set({ isOpen: false }),

  loadFromDB: async () => {
    try {
      const items = await cartDB.getAll();
      const totals = computeTotals(items);
      set({ items, ...totals });
    } catch (err) {
      console.error('[CartStore] Failed to load from IndexedDB', err);
    }
  },
}));
