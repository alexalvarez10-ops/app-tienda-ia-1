import type { InventoryItem } from '@/types';

const CHANNEL_NAME = 'fashion-store-realtime-sync';
const STORAGE_FALLBACK_KEY = 'fs_realtime_sync_event';

export type SyncMessage =
  | { type: 'inventory:updated'; items: InventoryItem[]; senderId: string; ts: number }
  | { type: 'sales:updated'; senderId: string; ts: number };

const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}`;

let sharedChannel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(CHANNEL_NAME);
  }
  return sharedChannel;
}

export function broadcastInventoryUpdate(items: InventoryItem[]): void {
  if (items.length === 0 || typeof window === 'undefined') return;
  const payload: SyncMessage = {
    type: 'inventory:updated',
    items,
    senderId: TAB_ID,
    ts: Date.now(),
  };

  try {
    getChannel()?.postMessage(payload);
  } catch {
    // ignore BroadcastChannel errors
  }

  try {
    localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function broadcastSalesUpdate(): void {
  if (typeof window === 'undefined') return;
  const payload: SyncMessage = {
    type: 'sales:updated',
    senderId: TAB_ID,
    ts: Date.now(),
  };

  try {
    getChannel()?.postMessage(payload);
  } catch {
    // ignore
  }

  try {
    localStorage.setItem(STORAGE_FALLBACK_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function subscribeCrossTabSync(
  onMessage: (message: SyncMessage) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handlePayload = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as SyncMessage;
    if (msg.senderId === TAB_ID) return;
    onMessage(msg);
  };

  const channel = getChannel();
  const channelListener = (event: MessageEvent<SyncMessage>) => {
    handlePayload(event.data);
  };
  channel?.addEventListener('message', channelListener);

  const storageListener = (event: StorageEvent) => {
    if (event.key !== STORAGE_FALLBACK_KEY || !event.newValue) return;
    try {
      handlePayload(JSON.parse(event.newValue));
    } catch {
      // ignore invalid JSON
    }
  };
  window.addEventListener('storage', storageListener);

  return () => {
    channel?.removeEventListener('message', channelListener);
    window.removeEventListener('storage', storageListener);
  };
}
