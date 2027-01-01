/**
 * Lightweight in-memory stale-while-revalidate (SWR) cache for browser tab navigation.
 * Scoped to the active tab and keyed by resource + businessId.
 * Always cleared on logout so no data can leak across sessions.
 */
interface CacheEntry<T> {
  data: T;
  at: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const DEFAULT_MAX_AGE_MS = 5 * 60_000; // 5 minutes stale window

export function getCached<T>(key: string, maxAgeMs = DEFAULT_MAX_AGE_MS): T | undefined {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.at > maxAgeMs) {
    store.delete(key);
    return undefined;
  }
  return entry.data as T;
}

export function setCached<T>(key: string, data: T): void {
  store.set(key, { data, at: Date.now() });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    store.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function clearAllCache(): void {
  store.clear();
}
