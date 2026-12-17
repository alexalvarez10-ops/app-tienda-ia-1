import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  type DocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { v4 as uuidv4 } from 'uuid';
import { auth, db, functions } from './client';
import {
  COLLECTIONS,
  fetchCollection,
  persistDocument,
} from './firestore';
import type { InventoryItem, Order, Product, Sale } from '@/types';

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
  | { type: 'order'; order: Order };

export interface StockCommitResult {
  items: InventoryItem[];
  syncStatus: 'saved' | 'queued';
}

export async function registerSaleReturn(
  saleId: string,
  items: Array<{ variantId: string; quantity: number }>
): Promise<InventoryItem[]> {
  const submitReturn = httpsCallable<
    {
      saleId: string;
      idempotencyKey: string;
      items: Array<{ variantId: string; quantity: number }>;
    },
    { ok: boolean; idempotencyKey: string }
  >(functions, 'applyReturn');
  const result = await submitReturn({
    saleId,
    idempotencyKey: uuidv4(),
    items,
  });
  if (!result.data.ok) throw new Error('Firebase no confirmó la devolución.');
  const inventory = await fetchInventory();
  return inventory.filter((item) =>
    items.some((returned) => returned.variantId === item.variantId)
  );
}

export function getInventorySyncErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/permission-denied|permission denied/i.test(message)) {
    return 'Firebase ha denegado la operación. Comprueba el rol y las reglas de seguridad.';
  }
  if (/unavailable|network|offline/i.test(message)) {
    return 'Sin conexión con Firebase. La operación queda pendiente de sincronización local.';
  }
  return `No se pudo sincronizar el inventario con Firebase: ${message}`;
}

export async function fetchInventory(): Promise<InventoryItem[]> {
  return fetchCollection<InventoryItem>(COLLECTIONS.inventory);
}

export async function seedMissingInventoryFromProducts(
  products: Product[]
): Promise<InventoryItem[]> {
  if (products.length === 0) return fetchInventory();

  const existing = await getDocs(collection(db, COLLECTIONS.inventory));
  const missing = products.flatMap((product) =>
    product.variants
      .map((variant): InventoryItem => ({
        productId: product.id,
        variantId: variant.id,
        sku: variant.sku,
        stock: variant.stock,
        minStock: 5,
        location: 'Tienda Principal',
        lastUpdated: new Date().toISOString(),
      }))
  );

  const existingIds = new Set(existing.docs.map((snapshot) => snapshot.id));
  const missingItems = missing.filter((item) => !existingIds.has(item.variantId));
  await Promise.all(
    missingItems.map((item) =>
      runTransaction(db, async (transaction) => {
        const reference = doc(db, COLLECTIONS.inventory, item.variantId);
        const current = await transaction.get(reference);
        if (!current.exists()) transaction.set(reference, item);
      })
    )
  );

  return fetchInventory();
}

export async function upsertInventoryItem(
  item: InventoryItem
): Promise<'saved' | 'queued'> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión antes de ajustar el inventario.');
  if (!Number.isInteger(item.stock) || item.stock < 0) {
    throw new Error('El stock debe ser un número entero igual o superior a cero.');
  }

  const idempotencyKey = uuidv4();
  const adjustment = {
    id: idempotencyKey,
    idempotencyKey,
    userId: user.uid,
    productId: item.productId,
    variantId: item.variantId,
    stock: item.stock,
    note: 'Ajuste manual de inventario',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const reference = doc(db, COLLECTIONS.inventoryAdjustments, idempotencyKey);
  const writeStatus = await saveForSynchronization(reference, adjustment);
  return writeStatus === 'queued' ? 'queued' : waitForAdjustment(reference);
}

export function subscribeInventory(
  onData: (items: InventoryItem[], meta: { fromCache: boolean }) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, COLLECTIONS.inventory)),
    { includeMetadataChanges: true },
    (snapshot) => {
      onData(
      snapshot.docs.map((document) =>
        ({ ...document.data(), variantId: document.id }) as InventoryItem
      ),
        { fromCache: snapshot.metadata.fromCache }
      );
    },
    (error) => onError?.(error)
  );
}

export async function commitStockDeductionTransaction(
  items: StockCheckItem[],
  timestamp: string,
  record: StockDeductionRecord
): Promise<StockCommitResult> {
  if (items.length === 0) {
    throw new Error('No hay productos para registrar en la operación.');
  }

  const mergedItems = new Map<string, StockCheckItem>();
  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error(`Cantidad inválida para ${item.name}.`);
    }
    const current = mergedItems.get(item.variantId);
    if (current) current.quantity += item.quantity;
    else mergedItems.set(item.variantId, { ...item });
  }

  const updatedItems = [...mergedItems.values()].map((item): InventoryItem => ({
    productId: item.productId,
    variantId: item.variantId,
    sku: item.sku,
    stock: item.fallbackStock - item.quantity,
    minStock: 5,
    location: 'Tienda Principal',
    lastUpdated: timestamp,
  }));
  for (const item of updatedItems) {
    const requested = mergedItems.get(item.variantId)?.quantity ?? 0;
    if (!Number.isInteger(item.stock) || item.stock < 0 || requested <= 0) {
      throw new InsufficientStockError(
        `Stock insuficiente para ${mergedItems.get(item.variantId)?.name ?? item.variantId}.`
      );
    }
  }

  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión para registrar ventas y movimientos.');
  const collectionName = record.type === 'sale' ? COLLECTIONS.sales : COLLECTIONS.orders;
  const operationId = record.type === 'sale' ? record.sale.id : record.order.id;
  const operationRef = doc(db, collectionName, operationId);

  let existing: DocumentSnapshot | null = null;
  try {
    existing = navigator.onLine
      ? await getDoc(operationRef)
      : await getDocFromCache(operationRef);
  } catch {
    existing = null;
  }

  if (existing?.exists()) {
    const status = existing.data().status;
    if (status === 'rejected' || status === 'cancelled') {
      throw new Error(
        existing.data().errorMessage ??
          existing.data().processingError ??
          'La operación anterior fue rechazada por Firebase.'
      );
    }
    return {
      items: updatedItems,
      syncStatus:
        status === 'completed' || status === 'confirmed'
          ? 'saved'
          : await waitForProcessing(operationRef, record.type),
    };
  }

  const pendingRecord =
    record.type === 'sale'
      ? { ...record.sale, status: 'pending', createdAt: timestamp, updatedAt: timestamp }
      : {
          ...record.order,
          status: 'pending',
          customerId: record.order.customerId ?? user.uid,
          createdAt: timestamp,
          updatedAt: timestamp,
        };

  const writeStatus = await saveForSynchronization(operationRef, pendingRecord);
  const syncStatus =
    writeStatus === 'queued'
      ? 'queued'
      : await waitForProcessing(operationRef, record.type);
  return { items: updatedItems, syncStatus };
}

async function saveForSynchronization(
  reference: ReturnType<typeof doc>,
  data: Record<string, unknown>
): Promise<'saved' | 'queued'> {
  return persistDocument(reference, data);
}

function waitForProcessing(
  reference: ReturnType<typeof doc>,
  type: StockDeductionRecord['type']
): Promise<'saved' | 'queued'> {
  const completedStatus = type === 'sale' ? 'completed' : 'confirmed';
  return new Promise((resolve, reject) => {
    let settled = false;
    let unsubscribe: Unsubscribe = () => {};
    let timeout: number | undefined;

    const cleanup = () => {
      unsubscribe();
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
    const finish = (status: 'saved' | 'queued') => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(status);
    };

    unsubscribe = onSnapshot(
      reference,
      (snapshot) => {
        const status = snapshot.data()?.status;
        if (status === completedStatus) finish('saved');
        if (status === 'rejected' || status === 'cancelled') {
          if (settled) return;
          settled = true;
          cleanup();
          reject(
            new Error(
              snapshot.data()?.errorMessage ??
                snapshot.data()?.processingError ??
                'Firebase rechazó la operación.'
            )
          );
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      }
    );
    timeout = window.setTimeout(() => finish('queued'), 8000);
  });
}

function waitForAdjustment(
  reference: ReturnType<typeof doc>
): Promise<'saved' | 'queued'> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let unsubscribe: Unsubscribe = () => {};
    let timeout: number | undefined;
    const cleanup = () => {
      unsubscribe();
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
    const finish = (status: 'saved' | 'queued') => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(status);
    };

    unsubscribe = onSnapshot(
      reference,
      (snapshot) => {
        const status = snapshot.data()?.status;
        if (status === 'completed') finish('saved');
        if (status === 'rejected') {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(snapshot.data()?.errorMessage ?? 'Firebase rechazó el ajuste.'));
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(error);
      }
    );
    timeout = window.setTimeout(() => finish('queued'), 8000);
  });
}
