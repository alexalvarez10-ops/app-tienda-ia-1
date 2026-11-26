import { useState, useEffect, useCallback } from 'react';
import { getDB } from '@/lib/db/indexedDB';

type StoreName = 'cart' | 'favorites' | 'orders' | 'sales' | 'tickets' | 'inventory' | 'config';

/**
 * Generic IndexedDB hook wrapping src/lib/db/indexedDB.ts
 */
export function useIDB<T>(storeName: StoreName) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const db = await getDB();
      const items = (await db.getAll(storeName)) as unknown as T[];
      setData(items);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error leyendo IndexedDB';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [storeName]);

  const putItem = useCallback(
    async (item: T) => {
      const db = await getDB();
      await db.put(storeName, item as never);
      await refresh();
    },
    [storeName, refresh]
  );

  const deleteItem = useCallback(
    async (key: string) => {
      const db = await getDB();
      await db.delete(storeName, key);
      await refresh();
    },
    [storeName, refresh]
  );

  const clearStore = useCallback(async () => {
    const db = await getDB();
    await db.clear(storeName);
    setData([]);
  }, [storeName]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    data,
    loading,
    error,
    refresh,
    putItem,
    deleteItem,
    clearStore,
  };
}
