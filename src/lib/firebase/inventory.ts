import {
  get,
  onValue,
  ref,
  runTransaction,
  set,
  type Unsubscribe,
} from 'firebase/database';
import { firebaseConfig, realtimeDatabase } from './client';
import { COLLECTIONS, stripUndefined } from './firestore';
import type { InventoryItem, Product } from '@/types';

export class InsufficientStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientStockError';
  }
}

export interface StockCheckItem {
  productId: string;
  variantId: string;
  name: string;
  size: string;
  color: string;
  sku: string;
  quantity: number;
  fallbackStock: number;
}

function requireDatabaseUrl(): void {
  if (!firebaseConfig.databaseURL) {
    throw new Error(
      'Falta VITE_FIREBASE_DATABASE_URL. Crea Realtime Database en Firebase y configura su URL.'
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toInventoryItems(value: unknown): InventoryItem[] {
  if (!isRecord(value)) return [];

  return Object.entries(value).flatMap(([variantId, rawItem]) => {
    if (!isRecord(rawItem) || typeof rawItem.stock !== 'number') return [];
    return [{ ...rawItem, variantId } as InventoryItem];
  });
}

export function getInventorySyncErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (!firebaseConfig.databaseURL) {
    return 'Configura VITE_FIREBASE_DATABASE_URL con la URL de Realtime Database en Firebase.';
  }
  if (/permission_denied|permission denied/i.test(message)) {
    return 'Firebase ha denegado el acceso al stock. Inicia sesión con una cuenta Firebase y revisa las reglas de Realtime Database.';
  }
  return `No se pudo sincronizar el stock con Firebase: ${message}`;
}

/**
 * Seeds missing product variants in Realtime Database without overwriting stock.
 */
export async function seedMissingInventoryFromProducts(
  products: Product[]
): Promise<InventoryItem[]> {
  requireDatabaseUrl();
  const now = new Date().toISOString();
  const missing: InventoryItem[] = [];
  for (const product of products) {
    for (const variant of product.variants) {
      missing.push({
        productId: product.id,
        variantId: variant.id,
        sku: variant.sku,
        stock: variant.stock,
        minStock: 5,
        location: 'Tienda Principal',
        lastUpdated: now,
      });
    }
  }

  if (missing.length === 0) return fetchInventory();

  const result = await runTransaction(
    ref(realtimeDatabase, COLLECTIONS.inventory),
    (currentValue) => {
      const current = isRecord(currentValue) ? { ...currentValue } : {};
      for (const item of missing) {
        if (!(item.variantId in current)) {
          current[item.variantId] = item;
        }
      }
      return current;
    },
    { applyLocally: false }
  );
  return toInventoryItems(result.snapshot.val());
}

export async function fetchInventory(): Promise<InventoryItem[]> {
  requireDatabaseUrl();
  const snapshot = await get(ref(realtimeDatabase, COLLECTIONS.inventory));
  return toInventoryItems(snapshot.val());
}

export async function upsertInventoryItem(item: InventoryItem): Promise<void> {
  requireDatabaseUrl();
  await set(
    ref(realtimeDatabase, `${COLLECTIONS.inventory}/${item.variantId}`),
    stripUndefined(item)
  );
}

export function subscribeInventory(
  onData: (items: InventoryItem[], meta: { fromCache: boolean }) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!firebaseConfig.databaseURL) {
    onError?.(new Error('Falta VITE_FIREBASE_DATABASE_URL.'));
    return () => {};
  }

  return onValue(
    ref(realtimeDatabase, COLLECTIONS.inventory),
    (snapshot) => {
      onData(toInventoryItems(snapshot.val()), { fromCache: false });
    },
    (error) => {
      onError?.(error);
    }
  );
}

/**
 * Atomically validates and decrements all requested variants in Realtime Database.
 */
export async function commitStockDeductionTransaction(
  items: StockCheckItem[],
  timestamp: string
): Promise<InventoryItem[]> {
  requireDatabaseUrl();

  const mergedItems = new Map<string, StockCheckItem>();
  for (const item of items) {
    const existing = mergedItems.get(item.variantId);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      mergedItems.set(item.variantId, { ...item });
    }
  }

  let stockError: InsufficientStockError | null = null;
  const result = await runTransaction(
    ref(realtimeDatabase, COLLECTIONS.inventory),
    (currentValue) => {
      stockError = null;
      const current = isRecord(currentValue) ? { ...currentValue } : {};

      for (const item of mergedItems.values()) {
        const rawExisting = current[item.variantId];
        const existing = isRecord(rawExisting) ? rawExisting : undefined;
        const storedStock = existing?.stock;
        const currentStock =
          typeof storedStock === 'number' && Number.isFinite(storedStock)
            ? storedStock
            : item.fallbackStock;

        if (currentStock < item.quantity) {
          stockError = new InsufficientStockError(
            `Stock insuficiente para ${item.name} (${item.size}/${item.color}). Disponible: ${currentStock}`
          );
          return;
        }

        const updatedItem: InventoryItem = {
          productId: item.productId,
          variantId: item.variantId,
          sku:
            typeof existing?.sku === 'string' ? existing.sku : item.sku,
          stock: currentStock - item.quantity,
          minStock:
            typeof existing?.minStock === 'number' ? existing.minStock : 5,
          location:
            typeof existing?.location === 'string'
              ? existing.location
              : 'Tienda Principal',
          lastUpdated: timestamp,
        };
        current[item.variantId] = updatedItem;
      }

      return current;
    },
    { applyLocally: false }
  );

  if (!result.committed) {
    if (stockError) throw stockError;
    throw new Error('Firebase no pudo confirmar la actualización del stock.');
  }

  return Array.from(mergedItems.keys()).flatMap((variantId) => {
    const rawItem = result.snapshot.child(variantId).val();
    return isRecord(rawItem)
      ? [{ ...rawItem, variantId } as InventoryItem]
      : [];
  });
}
