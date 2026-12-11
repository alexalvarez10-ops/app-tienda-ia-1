import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './client';

export const COLLECTIONS = {
  products: 'products',
  categories: 'categories',
  inventory: 'inventory',
  inventoryMovements: 'inventoryMovements',
  sales: 'sales',
  tickets: 'tickets',
  orders: 'orders',
  config: 'config',
  promotions: 'promotions',
  users: 'users',
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];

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
  return snap.docs.map((d) => d.data() as T);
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
): Promise<void> {
  const clean = stripUndefined(data);
  await setDoc(doc(db, collectionName, id), clean, { merge: true });
}

export async function removeDocument(
  collectionName: string,
  id: string
): Promise<void> {
  await deleteDoc(doc(db, collectionName, id));
}

export function subscribeCollection<T>(
  collectionName: string,
  onData: (items: T[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, collectionName),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as T));
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Seeds a Firestore collection only if it currently has 0 documents.
 * Uses a single writeBatch for atomic initialization.
 */
export async function ensureCollectionSeeded<T extends object>(
  collectionName: string,
  seedItems: T[],
  getId: (item: T) => string
): Promise<boolean> {
  if (seedItems.length === 0) return false;
  const existing = await getDocs(query(collection(db, collectionName), limit(1)));
  if (!existing.empty) return false;

  const batch = writeBatch(db);
  for (const item of seedItems) {
    const id = getId(item);
    batch.set(doc(db, collectionName, id), stripUndefined(item));
  }
  await batch.commit();
  return true;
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
