import { httpsCallable } from 'firebase/functions';
import {
  cartDB,
  configDB,
  favoritesDB,
  inventoryDB,
  ordersDB,
  salesDB,
  ticketsDB,
} from '@/lib/db/indexedDB';
import { functions } from './client';
import { uploadImage } from './storage';

type LegacyCollection =
  | 'products'
  | 'product_costs'
  | 'categories'
  | 'inventory'
  | 'sales'
  | 'tickets'
  | 'orders'
  | 'customers'
  | 'promotions'
  | 'config'
  | 'inventory_movements'
  | 'users';

interface MigrationResult {
  collection: string;
  inserted: number;
  existing: number;
  verified: number;
}

interface LegacyRecord extends Record<string, unknown> {
  id: string;
}

const LEGACY_KEYS: Partial<Record<LegacyCollection, string[]>> = {
  products: ['fs_admin_products'],
  categories: ['fs_admin_categories'],
  promotions: ['fs_admin_promotions'],
  users: ['fs_admin_users'],
  config: ['fs_admin_extended_config'],
};

const DEMO_IDS: Partial<Record<LegacyCollection, Set<string>>> = {
  products: new Set(Array.from({ length: 22 }, (_, index) => `prod-${String(index + 1).padStart(3, '0')}`)),
  categories: new Set(['cat-1', 'cat-2', 'cat-3', 'cat-4', 'cat-5']),
  promotions: new Set(['promo-1', 'promo-2', 'promo-3']),
  users: new Set(['usr-1', 'usr-2', 'usr-3', 'usr-4']),
  sales: new Set(['SALE-1001', 'SALE-1002', 'SALE-1003', 'SALE-1004', 'SALE-1005', 'SALE-1006']),
  tickets: new Set(['TKT-1001', 'TKT-1002', 'TKT-1003', 'TKT-1004', 'TKT-1005', 'TKT-1006']),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readLocalRecords(key: string): LegacyRecord[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value)) {
      return value.filter(
        (item): item is LegacyRecord =>
          isRecord(item) && typeof item.id === 'string' && item.id.length > 0
      );
    }
    if (isRecord(value)) {
      return [{ id: 'store', ...value }];
    }
    return [];
  } catch (error) {
    throw new Error(`No se pudo leer ${key}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function removeKnownDemoRecords(
  collection: LegacyCollection,
  records: LegacyRecord[]
): LegacyRecord[] {
  const demoIds = DEMO_IDS[collection];
  return records.filter((record) => {
    if (demoIds?.has(record.id)) return false;
    if (typeof record.notes === 'string' && /pedido demo/i.test(record.notes)) return false;
    return true;
  });
}

async function uploadEmbeddedProductImages(
  products: LegacyRecord[]
): Promise<LegacyRecord[]> {
  return Promise.all(
    products.map(async (product) => {
      const images = product.images;
      if (!Array.isArray(images)) return product;
      const uploaded = await Promise.all(
        images.map(async (image, index) => {
          if (typeof image !== 'string' || !image.startsWith('data:image/')) {
            return image;
          }
          const response = await fetch(image);
          const blob = await response.blob();
          const extension = blob.type.split('/')[1] || 'image';
          const file = new File([blob], `legacy-${index}.${extension}`, { type: blob.type });
          return uploadImage(file, `products/${product.id}/legacy-${index}.${extension}`);
        })
      );
      return { ...product, images: uploaded };
    })
  );
}

export async function migrateLegacyData(): Promise<{
  local: MigrationResult[];
  realtime: Record<string, unknown>;
  costs: { moved: number; alreadyPresent: number; verified: number };
}> {
  const migrateCosts = httpsCallable<
    Record<string, never>,
    { moved: number; alreadyPresent: number; verified: number }
  >(functions, 'migrateProductCosts');
  const costsResult = await migrateCosts({});
  const sources: Partial<Record<LegacyCollection, LegacyRecord[]>> = {};
  for (const [collection, keys] of Object.entries(LEGACY_KEYS)) {
    const records = keys.flatMap(readLocalRecords);
    sources[collection as LegacyCollection] = removeKnownDemoRecords(
      collection as LegacyCollection,
      records
    );
  }

  const [
    cachedSales,
    cachedOrders,
    cachedTickets,
    cachedInventory,
    cachedConfig,
  ] = await Promise.all([
    salesDB.getAll(),
    ordersDB.getAll(),
    ticketsDB.getAll(),
    inventoryDB.getAll(),
    configDB.get(),
  ]);
  const localProducts = sources.products ?? [];
  sources.product_costs = localProducts.flatMap((product) =>
    typeof product.purchasePrice === 'number' && Number.isFinite(product.purchasePrice)
      ? [{ id: product.id, purchasePrice: product.purchasePrice }]
      : []
  );
  const publicProducts = localProducts.map(({ purchasePrice: _purchasePrice, ...product }) => product);
  sources.products = await uploadEmbeddedProductImages(publicProducts);
  sources.sales = removeKnownDemoRecords(
    'sales',
    cachedSales.map((record) => ({ ...record, id: record.id }))
  );
  sources.orders = removeKnownDemoRecords(
    'orders',
    cachedOrders.map((record) => ({ ...record, id: record.id }))
  );
  sources.tickets = removeKnownDemoRecords(
    'tickets',
    cachedTickets.map((record) => ({ ...record, id: record.id }))
  );
  sources.inventory = cachedInventory.map((item) => ({
    ...item,
    id: item.variantId,
  }));
  if (cachedConfig) {
    sources.config = [
      { id: 'store', ...cachedConfig },
      ...(sources.config ?? []).filter((record) => record.id !== 'store'),
    ];
  }

  const importRecords = httpsCallable<
    { collection: LegacyCollection; records: LegacyRecord[] },
    MigrationResult
  >(functions, 'importLegacyDocuments');
  const results: MigrationResult[] = [];

  for (const [collection, records] of Object.entries(sources) as [
    LegacyCollection,
    LegacyRecord[],
  ][]) {
    if (!records?.length) continue;
    for (let offset = 0; offset < records.length; offset += 200) {
      const chunk = records.slice(offset, offset + 200);
      const result = await importRecords({ collection, records: chunk });
      results.push(result.data);
    }
  }

  const migrateRealtime = httpsCallable<Record<string, never>, Record<string, unknown>>(
    functions,
    'migrateLegacyRealtimeData'
  );
  const realtimeResult = await migrateRealtime({});
  return { local: results, realtime: realtimeResult.data, costs: costsResult.data };
}

export async function getLocalDataCounts(): Promise<Record<string, number>> {
  const [cart, favorites, sales, orders, tickets, inventory] = await Promise.all([
    cartDB.getAll(),
    favoritesDB.getAll(),
    salesDB.getAll(),
    ordersDB.getAll(),
    ticketsDB.getAll(),
    inventoryDB.getAll(),
  ]);
  return {
    cart: cart.length,
    favorites: favorites.length,
    sales: sales.length,
    orders: orders.length,
    tickets: tickets.length,
    inventory: inventory.length,
  };
}
