import {
  get,
  onValue,
  push,
  ref,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import {
  ensureFirebaseAuthenticated,
  firebaseConfig,
  realtimeDatabase,
} from './client';
import { COLLECTIONS, stripUndefined } from './firestore';
import type { InventoryItem, Product, Sale } from '@/types';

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

export type StockDeductionRecord =
  | { type: 'sale'; sale: Sale }
  | { type: 'order'; orderId: string };

interface PreparedDeductionRecords {
  updates: Record<string, unknown>;
  verificationPath: string;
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
    return 'Firebase ha denegado el acceso al stock. Comprueba que el acceso anónimo esté habilitado en Authentication y que las reglas de Realtime Database permitan usuarios autenticados.';
  }
  if (/auth\/operation-not-allowed/i.test(message)) {
    return 'El acceso anónimo está deshabilitado en Firebase Authentication. Habilítalo en la consola del proyecto para sincronizar el stock.';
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
  await ensureFirebaseAuthenticated();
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
  await ensureFirebaseAuthenticated();
  const snapshot = await get(ref(realtimeDatabase, COLLECTIONS.inventory));
  return toInventoryItems(snapshot.val());
}

export async function upsertInventoryItem(item: InventoryItem): Promise<void> {
  requireDatabaseUrl();
  await ensureFirebaseAuthenticated();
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

  let cancelled = false;
  let unsubscribe: Unsubscribe | null = null;
  void ensureFirebaseAuthenticated()
    .then(() => {
      if (cancelled) return;
      unsubscribe = onValue(
        ref(realtimeDatabase, COLLECTIONS.inventory),
        (snapshot) => {
          onData(toInventoryItems(snapshot.val()), { fromCache: false });
        },
        (error) => {
          onError?.(error);
        }
      );
    })
    .catch((error: unknown) => {
      if (cancelled) return;
      const authError =
        error instanceof Error ? error : new Error(String(error));
      if (onError) {
        onError(authError);
      } else {
        console.error('[Firebase Inventory] Could not authenticate subscription:', authError);
      }
    });

  return () => {
    cancelled = true;
    unsubscribe?.();
  };
}

/**
 * Atomically validates and decrements all requested variants in Realtime Database.
 */
export async function commitStockDeductionTransaction(
  items: StockCheckItem[],
  timestamp: string,
  record: StockDeductionRecord
): Promise<InventoryItem[]> {
  requireDatabaseUrl();
  await ensureFirebaseAuthenticated();

  if (items.length === 0) {
    throw new Error('No hay productos para descontar del inventario.');
  }

  const mergedItems = new Map<string, StockCheckItem>();
  for (const item of items) {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new Error(`Cantidad inválida para ${item.name}.`);
    }

    const existing = mergedItems.get(item.variantId);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      mergedItems.set(item.variantId, { ...item });
    }
  }

  if (record.type === 'sale') {
    const existingSale = await get(
      ref(realtimeDatabase, `${COLLECTIONS.sales}/${record.sale.id}`)
    );
    if (existingSale.exists()) {
      return fetchInventory();
    }
    validateSaleItems(record.sale, mergedItems);
  }
  const preparedRecords = prepareDeductionRecords(
    Array.from(mergedItems.values()),
    timestamp,
    record
  );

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

  const updatedInventory = Array.from(mergedItems.keys()).flatMap((variantId) => {
    const rawItem = result.snapshot.child(variantId).val();
    return isRecord(rawItem)
      ? [{ ...rawItem, variantId } as InventoryItem]
      : [];
  });

  await persistDeductionRecords(preparedRecords, Array.from(mergedItems.values()));
  return updatedInventory;
}

function validateSaleItems(
  sale: Sale,
  stockItems: Map<string, StockCheckItem>
): void {
  const soldQuantities = new Map<string, number>();
  for (const item of sale.items) {
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw new Error('La venta contiene una cantidad inválida.');
    }
    soldQuantities.set(
      item.variantId,
      (soldQuantities.get(item.variantId) ?? 0) + item.quantity
    );
  }

  if (
    soldQuantities.size !== stockItems.size ||
    Array.from(stockItems).some(
      ([variantId, item]) => soldQuantities.get(variantId) !== item.quantity
    )
  ) {
    throw new Error('Las líneas de la venta no coinciden con el descuento de stock.');
  }
}

function prepareDeductionRecords(
  items: StockCheckItem[],
  timestamp: string,
  record: StockDeductionRecord
): PreparedDeductionRecords {
  const updates: Record<string, unknown> = {};
  let verificationPath = '';

  if (record.type === 'sale') {
    const saleItems: Record<string, unknown> = {};
    for (const item of record.sale.items) {
      const itemId = push(
        ref(
          realtimeDatabase,
          `${COLLECTIONS.sales}/${record.sale.id}/items`
        )
      ).key;
      if (!itemId) {
        throw new Error('Firebase no pudo generar el identificador de una línea de venta.');
      }

      const stockItem = items.find((candidate) => candidate.variantId === item.variantId);
      if (!stockItem) {
        throw new Error(`No se encontró el SKU de la variante ${item.variantId}.`);
      }
      saleItems[itemId] = {
        productId: item.productId,
        productName: item.name,
        sku: stockItem.sku,
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: item.price,
        subtotal: Number((item.price * item.quantity).toFixed(2)),
        size: item.size,
        color: item.color,
      };
    }

    updates[`${COLLECTIONS.sales}/${record.sale.id}`] = stripUndefined({
      date: record.sale.createdAt,
      total: record.sale.total,
      paymentMethod: record.sale.paymentMethod,
      status: 'completed',
      subtotal: record.sale.subtotal,
      tax: record.sale.tax,
      discount: record.sale.discount,
      staffId: record.sale.staffId,
      ticketId: record.sale.ticketId,
      items: saleItems,
    });
    verificationPath = `${COLLECTIONS.sales}/${record.sale.id}`;
  }

  for (const item of items) {
    const movementId = push(
      ref(realtimeDatabase, COLLECTIONS.inventoryMovements)
    ).key;
    if (!movementId) {
      throw new Error('Firebase no pudo generar el identificador de un movimiento de stock.');
    }

    updates[`${COLLECTIONS.inventoryMovements}/${movementId}`] = {
      productId: item.productId,
      variantId: item.variantId,
      sku: item.sku,
      ...(record.type === 'sale'
        ? { saleId: record.sale.id, note: 'Venta TPV' }
        : { orderId: record.orderId, note: 'Pedido web' }),
      type: 'out',
      quantity: item.quantity,
      date: timestamp,
    };
    if (!verificationPath) {
      verificationPath = `${COLLECTIONS.inventoryMovements}/${movementId}`;
    }
  }

  if (!verificationPath) {
    throw new Error('No se pudo preparar el registro de los movimientos de stock.');
  }
  return { updates, verificationPath };
}

async function persistDeductionRecords(
  prepared: PreparedDeductionRecords,
  items: StockCheckItem[]
): Promise<void> {
  const { updates, verificationPath } = prepared;
  try {
    await update(ref(realtimeDatabase), updates);
  } catch (writeError) {
    let recordsExist: boolean;
    try {
      recordsExist = (await get(ref(realtimeDatabase, verificationPath))).exists();
    } catch (verificationError) {
      throw new Error(
        `El stock se descontó, pero no se pudo verificar si el registro se guardó. ` +
          `Comprueba Firebase antes de reintentar. Error de escritura: ${errorMessage(writeError)}. ` +
          `Error de verificación: ${errorMessage(verificationError)}`
      );
    }

    if (recordsExist) return;

    try {
      await restoreStockDeduction(items);
    } catch (restoreError) {
      throw new Error(
        `No se guardó el ticket ni los movimientos y tampoco se pudo restaurar el stock. ` +
          `Revisa Firebase antes de continuar. Error de escritura: ${errorMessage(writeError)}. ` +
          `Error de restauración: ${errorMessage(restoreError)}`
      );
    }

    throw new Error(
      `No se guardó el ticket ni los movimientos; el stock se restauró. ` +
        errorMessage(writeError)
    );
  }
}

async function restoreStockDeduction(items: StockCheckItem[]): Promise<void> {
  const result = await runTransaction(
    ref(realtimeDatabase, COLLECTIONS.inventory),
    (currentValue) => {
      if (!isRecord(currentValue)) return;
      const current = { ...currentValue };
      for (const item of items) {
        const existing = current[item.variantId];
        if (!isRecord(existing) || typeof existing.stock !== 'number') {
          return;
        }
        current[item.variantId] = {
          ...existing,
          stock: existing.stock + item.quantity,
          lastUpdated: new Date().toISOString(),
        };
      }
      return current;
    },
    { applyLocally: false }
  );

  if (!result.committed) {
    throw new Error('Firebase no confirmó la restauración del stock.');
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
