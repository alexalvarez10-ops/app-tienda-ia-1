import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
  setDoc,
  type Unsubscribe,
  type DocumentReference,
} from 'firebase/firestore';
import { db } from './client';

export const COLLECTIONS = {
  products: 'products',
  productCosts: 'product_costs',
  categories: 'categories',
  inventory: 'inventory',
  inventoryMovements: 'inventory_movements',
  sales: 'sales',
  tickets: 'tickets',
  orders: 'orders',
  config: 'config',
  promotions: 'promotions',
  users: 'users',
  customers: 'customers',
  expenses: 'expenses',
  settings: 'settings',
  activityLogs: 'activity_logs',
  inventoryAdjustments: 'inventory_adjustments',
  returns: 'returns',
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];

export interface ActivePromotion {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  amount: number;
  expiry: string;
  active: boolean;
  description?: string;
  minPurchase?: number;
}

export async function fetchActivePromotion(
  rawCode: string,
  purchaseAmount: number
): Promise<ActivePromotion> {
  const code = rawCode.trim().toUpperCase();
  const matches = await getDocs(
    query(
      collection(db, COLLECTIONS.promotions),
      where('code', '==', code),
      where('active', '==', true),
      limit(2)
    )
  );
  if (matches.empty) throw new Error('El código no existe o no está activo.');
  if (matches.size > 1) {
    throw new Error('El código está duplicado; contacta con el administrador.');
  }

  const promotion = { id: matches.docs[0].id, ...matches.docs[0].data() } as ActivePromotion;
  if (
    !Number.isFinite(promotion.amount) ||
    promotion.amount <= 0 ||
    !['percentage', 'fixed'].includes(promotion.type)
  ) {
    throw new Error('La promoción tiene una configuración no válida.');
  }
  if (promotion.expiry && promotion.expiry < new Date().toISOString().slice(0, 10)) {
    throw new Error('El código de descuento ha caducado.');
  }
  if (purchaseAmount < (promotion.minPurchase ?? 0)) {
    throw new Error(
      `El importe mínimo para esta promoción es ${promotion.minPurchase?.toFixed(2) ?? '0.00'} €.`
    );
  }
  return promotion;
}

/**
 * Recursively strips undefined properties so Firestore writes never fail
 * on optional TypeScript fields.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = stripUndefined(val);
      }
    }
    return result as T;
  }
  return value;
}

export async function fetchCollection<T>(collectionName: string): Promise<T[]> {
  const snap = await getDocs(collection(db, collectionName));
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
}

export async function fetchDocument<T>(
  collectionName: string,
  id: string
): Promise<T | null> {
  const snap = await getDoc(doc(db, collectionName, id));
  return snap.exists() ? (snap.data() as T) : null;
}

export async function upsertDocument<T extends object>(
  collectionName: string,
  id: string,
  data: T
): Promise<'saved' | 'queued'> {
  return persistDocument(doc(db, collectionName, id), data, true);
}

export async function persistDocument<T extends object>(
  reference: DocumentReference,
  data: T,
  merge = false
): Promise<'saved' | 'queued'> {
  const clean = stripUndefined(data);
  const write = setDoc(reference, clean, { merge });
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    void write.catch(notifySyncError);
    return 'queued';
  }

  return waitForWrite(write);
}

export async function removeDocument(
  collectionName: string,
  id: string
): Promise<'saved' | 'queued'> {
  const write = deleteDoc(doc(db, collectionName, id));
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    void write.catch(notifySyncError);
    return 'queued';
  }

  return waitForWrite(write);
}

export function subscribeCollection<T>(
  collectionName: string,
  onData: (items: T[], meta: { fromCache: boolean; hasPendingWrites: boolean }) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, collectionName),
    { includeMetadataChanges: true },
    (snap) => {
      onData(
        snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T),
        {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        }
      );
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Merges remote Firestore records with local records (preferring remote on id collision,
 * while keeping local-only unsynced records).
 */
export function mergeById<T>(
  localItems: T[],
  remoteItems: T[],
  getId: (item: T) => string
): T[] {
  const map = new Map<string, T>();
  for (const item of localItems) {
    map.set(getId(item), item);
  }
  for (const item of remoteItems) {
    map.set(getId(item), item);
  }
  return Array.from(map.values());
}

export function notifySyncError(error: unknown): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('firebase-sync-error', {
      detail: error instanceof Error ? error.message : String(error),
    })
  );
}

function waitForWrite(write: Promise<void>): Promise<'saved' | 'queued'> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve('queued');
    }, 4000);

    void write.then(
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve('saved');
      },
      (error: unknown) => {
        notifySyncError(error);
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        reject(error);
      }
    );
  });
}
