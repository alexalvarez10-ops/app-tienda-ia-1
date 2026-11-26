import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  CartItem,
  FavoriteItem,
  Order,
  Sale,
  Ticket,
  InventoryItem,
  StoreConfig,
} from '../../types';

// ============================================================
// DB Schema
// ============================================================
interface FashionStoreDB extends DBSchema {
  cart: {
    key: string;
    value: CartItem;
  };
  favorites: {
    key: string;
    value: FavoriteItem;
  };
  orders: {
    key: string;
    value: Order;
    indexes: { 'by-status': string; 'by-date': string };
  };
  sales: {
    key: string;
    value: Sale;
    indexes: { 'by-date': string; 'by-staff': string };
  };
  tickets: {
    key: string;
    value: Ticket;
    indexes: { 'by-sale': string };
  };
  inventory: {
    key: string; // variantId
    value: InventoryItem;
    indexes: { 'by-product': string };
  };
  config: {
    key: string;
    value: { key: string; value: StoreConfig };
  };
}

// ============================================================
// Open DB
// ============================================================
const DB_NAME = 'fashion-store-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<FashionStoreDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<FashionStoreDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FashionStoreDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // Cart
        if (!db.objectStoreNames.contains('cart')) {
          db.createObjectStore('cart', { keyPath: 'id' });
        }

        // Favorites
        if (!db.objectStoreNames.contains('favorites')) {
          db.createObjectStore('favorites', { keyPath: 'id' });
        }

        // Orders
        if (!db.objectStoreNames.contains('orders')) {
          const ordersStore = db.createObjectStore('orders', { keyPath: 'id' });
          ordersStore.createIndex('by-status', 'status');
          ordersStore.createIndex('by-date', 'createdAt');
        }

        // Sales
        if (!db.objectStoreNames.contains('sales')) {
          const salesStore = db.createObjectStore('sales', { keyPath: 'id' });
          salesStore.createIndex('by-date', 'createdAt');
          salesStore.createIndex('by-staff', 'staffId');
        }

        // Tickets
        if (!db.objectStoreNames.contains('tickets')) {
          const ticketsStore = db.createObjectStore('tickets', { keyPath: 'id' });
          ticketsStore.createIndex('by-sale', 'saleId');
        }

        // Inventory
        if (!db.objectStoreNames.contains('inventory')) {
          const invStore = db.createObjectStore('inventory', { keyPath: 'variantId' });
          invStore.createIndex('by-product', 'productId');
        }

        // Config
        if (!db.objectStoreNames.contains('config')) {
          db.createObjectStore('config', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

// ============================================================
// CART
// ============================================================
export const cartDB = {
  async getAll(): Promise<CartItem[]> {
    const db = await getDB();
    return db.getAll('cart');
  },
  async put(item: CartItem): Promise<void> {
    const db = await getDB();
    await db.put('cart', item);
  },
  async delete(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('cart', id);
  },
  async clear(): Promise<void> {
    const db = await getDB();
    await db.clear('cart');
  },
};

// ============================================================
// FAVORITES
// ============================================================
export const favoritesDB = {
  async getAll(): Promise<FavoriteItem[]> {
    const db = await getDB();
    return db.getAll('favorites');
  },
  async put(item: FavoriteItem): Promise<void> {
    const db = await getDB();
    await db.put('favorites', item);
  },
  async delete(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('favorites', id);
  },
  async clear(): Promise<void> {
    const db = await getDB();
    await db.clear('favorites');
  },
};

// ============================================================
// ORDERS
// ============================================================
export const ordersDB = {
  async getAll(): Promise<Order[]> {
    const db = await getDB();
    return db.getAll('orders');
  },
  async getById(id: string): Promise<Order | undefined> {
    const db = await getDB();
    return db.get('orders', id);
  },
  async put(order: Order): Promise<void> {
    const db = await getDB();
    await db.put('orders', order);
  },
  async delete(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('orders', id);
  },
};

// ============================================================
// SALES (TPV)
// ============================================================
export const salesDB = {
  async getAll(): Promise<Sale[]> {
    const db = await getDB();
    return db.getAll('sales');
  },
  async getById(id: string): Promise<Sale | undefined> {
    const db = await getDB();
    return db.get('sales', id);
  },
  async put(sale: Sale): Promise<void> {
    const db = await getDB();
    await db.put('sales', sale);
  },
  async getByStaff(staffId: string): Promise<Sale[]> {
    const db = await getDB();
    return db.getAllFromIndex('sales', 'by-staff', staffId);
  },
};

// ============================================================
// TICKETS
// ============================================================
export const ticketsDB = {
  async getAll(): Promise<Ticket[]> {
    const db = await getDB();
    return db.getAll('tickets');
  },
  async getById(id: string): Promise<Ticket | undefined> {
    const db = await getDB();
    return db.get('tickets', id);
  },
  async getBySale(saleId: string): Promise<Ticket[]> {
    const db = await getDB();
    return db.getAllFromIndex('tickets', 'by-sale', saleId);
  },
  async put(ticket: Ticket): Promise<void> {
    const db = await getDB();
    await db.put('tickets', ticket);
  },
};

// ============================================================
// INVENTORY
// ============================================================
export const inventoryDB = {
  async getAll(): Promise<InventoryItem[]> {
    const db = await getDB();
    return db.getAll('inventory');
  },
  async getByVariant(variantId: string): Promise<InventoryItem | undefined> {
    const db = await getDB();
    return db.get('inventory', variantId);
  },
  async getByProduct(productId: string): Promise<InventoryItem[]> {
    const db = await getDB();
    return db.getAllFromIndex('inventory', 'by-product', productId);
  },
  async put(item: InventoryItem): Promise<void> {
    const db = await getDB();
    await db.put('inventory', item);
  },
};

// ============================================================
// CONFIG
// ============================================================
export const configDB = {
  async get(): Promise<StoreConfig | undefined> {
    const db = await getDB();
    const record = await db.get('config', 'store');
    return record?.value;
  },
  async set(config: StoreConfig): Promise<void> {
    const db = await getDB();
    await db.put('config', { key: 'store', value: config });
  },
};
