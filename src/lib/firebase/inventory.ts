import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
  writeBatch,
  type Transaction,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './client';
import { COLLECTIONS, stripUndefined } from './firestore';
import type { InventoryItem, Order, Product, Sale, Ticket } from '@/types';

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

/**
 * Ensures every product variant has an inventory document in Firestore without
 * overwriting existing inventory counts.
 */
export async function seedMissingInventoryFromProducts(
  products: Product[]
): Promise<InventoryItem[]> {
  const snap = await getDocs(collection(db, COLLECTIONS.inventory));
  const existingIds = new Set(snap.docs.map((d) => d.id));
  const existingItems = snap.docs.map((d) => d.data() as InventoryItem);

  const missing: InventoryItem[] = [];
  const now = new Date().toISOString();

  for (const product of products) {
    for (const variant of product.variants) {
      if (!existingIds.has(variant.id)) {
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
  }

  if (missing.length > 0) {
    const batch = writeBatch(db);
    for (const item of missing) {
      batch.set(doc(db, COLLECTIONS.inventory, item.variantId), stripUndefined(item));
    }
    await batch.commit();
  }

  return [...existingItems, ...missing];
}

export function subscribeInventory(
  onData: (items: InventoryItem[], meta: { fromCache: boolean }) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, COLLECTIONS.inventory),
    { includeMetadataChanges: true },
    (snap) => {
      onData(
        snap.docs.map((d) => d.data() as InventoryItem),
        { fromCache: snap.metadata.fromCache }
      );
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Shared atomic Firestore transaction: reads all variant inventory docs,
 * validates sufficient stock, decrements counts, and executes extra writes.
 */
async function runStockDeductionTransaction(
  items: StockCheckItem[],
  timestamp: string,
  onWrite: (tx: Transaction) => void
): Promise<InventoryItem[]> {
  return runTransaction(db, async (tx) => {
    // All reads must happen before any writes in a Firestore transaction
    const reads = await Promise.all(
      items.map(async (item) => {
        const invRef = doc(db, COLLECTIONS.inventory, item.variantId);
        const invSnap = await tx.get(invRef);
        return { item, invRef, invSnap };
      })
    );

    const updatedItems: InventoryItem[] = [];

    for (const { item, invSnap } of reads) {
      const existing = invSnap.exists() ? (invSnap.data() as InventoryItem) : undefined;
      const currentStock = existing ? existing.stock : item.fallbackStock;

      if (currentStock < item.quantity) {
        throw new InsufficientStockError(
          `Stock insuficiente para ${item.name} (${item.size}/${item.color}). Disponible: ${currentStock}`
        );
      }

      updatedItems.push({
        productId: item.productId,
        variantId: item.variantId,
        sku: existing?.sku ?? item.sku,
        stock: currentStock - item.quantity,
        minStock: existing?.minStock ?? 5,
        location: existing?.location ?? 'Tienda Principal',
        lastUpdated: timestamp,
      });
    }

    for (let i = 0; i < reads.length; i++) {
      tx.set(reads[i].invRef, stripUndefined(updatedItems[i]), { merge: true });
    }
    onWrite(tx);

    return updatedItems;
  });
}

/**
 * Atomically verifies stock, decrements inventory, and saves Sale + Ticket in
 * a single Firestore transaction so concurrent TPVs cannot oversell.
 */
export async function commitTPVSaleTransaction(
  items: StockCheckItem[],
  sale: Sale,
  ticket: Ticket
): Promise<InventoryItem[]> {
  return runStockDeductionTransaction(items, sale.createdAt, (tx) => {
    tx.set(doc(db, COLLECTIONS.sales, sale.id), stripUndefined(sale));
    tx.set(doc(db, COLLECTIONS.tickets, ticket.id), stripUndefined(ticket));
  });
}

/**
 * Atomically verifies stock, decrements inventory, and saves an online Order
 * so online purchases and TPVs always share consistent stock.
 */
export async function commitOnlineOrderTransaction(
  items: StockCheckItem[],
  order: Order
): Promise<InventoryItem[]> {
  return runStockDeductionTransaction(items, order.createdAt, (tx) => {
    tx.set(doc(db, COLLECTIONS.orders, order.id), stripUndefined(order));
  });
}
