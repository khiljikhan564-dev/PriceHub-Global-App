import { useEffect, useState } from 'react';
import type { ProductResult } from '../types';
import {
  decodeTamperProtectedJson,
  encodeTamperProtectedJson,
  isValidCachedProductList,
  sanitizeExternalHttpsUrl,
  sanitizePlainText,
} from './security';

interface NetworkInformationLike extends EventTarget {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g' | string;
  saveData?: boolean;
  downlink?: number;
  rtt?: number;
}

interface NavigatorWithConnection extends Navigator {
  connection?: NetworkInformationLike;
  mozConnection?: NetworkInformationLike;
  webkitConnection?: NetworkInformationLike;
}

function getNetworkConnection(): NetworkInformationLike | undefined {
  if (typeof navigator === 'undefined') return undefined;
  const nav = navigator as NavigatorWithConnection;
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection;
}

export function isSlowConnectionNow(): boolean {
  const conn = getNetworkConnection();
  if (!conn) return false;
  if (conn.saveData === true) return true;
  if (
    conn.effectiveType === 'slow-2g' ||
    conn.effectiveType === '2g' ||
    conn.effectiveType === '3g'
  ) {
    return true;
  }
  if (
    typeof conn.downlink === 'number' &&
    conn.downlink > 0 &&
    conn.downlink < 1.5
  ) {
    return true;
  }
  if (typeof conn.rtt === 'number' && conn.rtt > 350) {
    return true;
  }
  return false;
}

export function useSlowConnection(): boolean {
  const [isSlow, setIsSlow] = useState<boolean>(() => isSlowConnectionNow());

  useEffect(() => {
    const conn = getNetworkConnection();
    if (!conn || typeof conn.addEventListener !== 'function') return;

    const handleChange = () => {
      setIsSlow(isSlowConnectionNow());
    };
    conn.addEventListener('change', handleChange);
    return () => {
      conn.removeEventListener('change', handleChange);
    };
  }, []);

  return isSlow;
}

export interface CachedFeedEntry {
  products: ProductResult[];
  fetchedAt: string;
  hasMore: boolean;
  cachedAt: number;
}

const FEED_CACHE_INDEX_KEY = 'pricehub_feed_cache_index_v1';
const FEED_CACHE_PREFIX = 'pricehub_feed_v4:';
const LEGACY_CACHE_PREFIX = 'pricehub_feed_v1:';
const FEED_CACHE_TTL_MS = 45 * 60 * 1000; // 45 minutes fresh window
const IDB_NAME = 'pricehub_global_cache_db';
const IDB_STORE = 'feeds';
const MAX_CACHED_FEEDS = 12;

export function buildFeedCacheKey(params: {
  countryCode: string;
  currency?: string;
  language?: string;
  category: string;
  query: string;
}): string {
  const cleanQuery =
    sanitizePlainText(params.query, 60).toLowerCase() || 'home';
  const curr = sanitizePlainText(params.currency || 'DEF', 8).toUpperCase();
  const lang = sanitizePlainText(params.language || 'en', 8).toLowerCase();
  const cat = sanitizePlainText(params.category, 24).toLowerCase() || 'all';
  const country =
    sanitizePlainText(params.countryCode, 4).toUpperCase() || 'US';
  return `${FEED_CACHE_PREFIX}${country}:${curr}:${lang}:${cat}:${cleanQuery}`;
}

function isValidCachedFeedEntry(
  candidate: unknown
): candidate is CachedFeedEntry {
  if (!candidate || typeof candidate !== 'object') return false;
  const entry = candidate as Partial<CachedFeedEntry>;
  if (
    typeof entry.cachedAt !== 'number' ||
    typeof entry.fetchedAt !== 'string' ||
    typeof entry.hasMore !== 'boolean'
  ) {
    return false;
  }
  return isValidCachedProductList(entry.products);
}

function sanitizeProductImageUrlForCache(rawUrl: unknown, fallbackTitle: string): string {
  if (
    typeof rawUrl === 'string' &&
    (rawUrl.startsWith('/src/assets/') || rawUrl.startsWith('/assets/')) &&
    !rawUrl.includes('..') &&
    !/[<>"'`\\]/.test(rawUrl)
  ) {
    return rawUrl;
  }
  return rawUrl ? sanitizeExternalHttpsUrl(rawUrl, fallbackTitle) : '';
}

function sanitizeProductsForCache(products: ProductResult[]): ProductResult[] {
  return products.map((p) => ({
    ...p,
    id: sanitizePlainText(p.id, 120),
    title: sanitizePlainText(p.title, 200),
    brand: sanitizePlainText(p.brand, 60),
    bestStore: sanitizePlainText(p.bestStore, 80),
    formattedBestPrice: sanitizePlainText(p.formattedBestPrice, 40),
    formattedOriginalPrice: p.formattedOriginalPrice
      ? sanitizePlainText(p.formattedOriginalPrice, 40)
      : undefined,
    imageUrl: sanitizeProductImageUrlForCache(p.imageUrl, p.title),
    offers: (Array.isArray(p.offers) ? p.offers : []).slice(0, 8).map((o) => ({
      ...o,
      storeName: sanitizePlainText(o.storeName, 80),
      storeShortCode: sanitizePlainText(o.storeShortCode, 6),
      formattedPrice: sanitizePlainText(o.formattedPrice, 40),
      url: sanitizeExternalHttpsUrl(o.url, `${p.title} ${o.storeName}`),
    })),
  }));
}

function getStorageAdapter(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  }
}

function openFeedDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbFeed(
  cacheKey: string,
  allowStale = false
): Promise<CachedFeedEntry | null> {
  const db = await openFeedDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(cacheKey);
      getReq.onsuccess = () => {
        const raw = getReq.result as unknown;
        db.close();
        let entry: CachedFeedEntry | null = null;
        if (typeof raw === 'string') {
          const decoded = decodeTamperProtectedJson(
            cacheKey,
            raw,
            isValidCachedFeedEntry,
            true
          );
          entry = decoded?.data ?? null;
        } else if (isValidCachedFeedEntry(raw)) {
          entry = raw;
        }
        if (!entry) {
          resolve(null);
          return;
        }
        if (!allowStale && Date.now() - entry.cachedAt > FEED_CACHE_TTL_MS) {
          resolve(null);
          return;
        }
        resolve(entry);
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeIdbFeed(
  cacheKey: string,
  payload: CachedFeedEntry
): Promise<void> {
  const db = await openFeedDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const encoded = encodeTamperProtectedJson(cacheKey, payload);
      tx.objectStore(IDB_STORE).put(encoded, cacheKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function readCachedFeed(
  cacheKey: string,
  allowStale = false
): CachedFeedEntry | null {
  const storage = getStorageAdapter();
  if (!storage) return null;

  try {
    const raw = storage.getItem(cacheKey);
    if (!raw) return null;
    const decoded = decodeTamperProtectedJson(
      cacheKey,
      raw,
      isValidCachedFeedEntry,
      true
    );
    if (!decoded) {
      storage.removeItem(cacheKey);
      return null;
    }
    const parsed = decoded.data;
    if (!allowStale && Date.now() - parsed.cachedAt > FEED_CACHE_TTL_MS) {
      return null;
    }
    if (decoded.needsRewrap) {
      storage.setItem(
        cacheKey,
        encodeTamperProtectedJson(cacheKey, {
          ...parsed,
          products: sanitizeProductsForCache(parsed.products),
        })
      );
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function readCachedFeedAsync(
  cacheKey: string,
  allowStale = false
): Promise<CachedFeedEntry | null> {
  const syncHit = readCachedFeed(cacheKey, allowStale);
  if (syncHit) return syncHit;
  return readIdbFeed(cacheKey, allowStale);
}

export function writeCachedFeed(
  cacheKey: string,
  entry: Omit<CachedFeedEntry, 'cachedAt'>
): void {
  if (entry.products.length === 0) return;

  const safeProducts = sanitizeProductsForCache(entry.products);
  const compactProducts = safeProducts.slice(0, 20);
  const fullProducts = safeProducts.slice(0, 48);
  const cachedAt = Date.now();

  const localPayload: CachedFeedEntry = {
    products: compactProducts,
    fetchedAt: sanitizePlainText(entry.fetchedAt, 64),
    hasMore: Boolean(entry.hasMore),
    cachedAt,
  };

  void writeIdbFeed(cacheKey, {
    products: fullProducts,
    fetchedAt: localPayload.fetchedAt,
    hasMore: localPayload.hasMore,
    cachedAt,
  });

  const storage = getStorageAdapter();
  if (!storage) return;

  const encodedLocal = encodeTamperProtectedJson(cacheKey, localPayload);

  try {
    const rawIndex = storage.getItem(FEED_CACHE_INDEX_KEY);
    const index: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
    const safeIndex = Array.isArray(index)
      ? index.filter((k) => typeof k === 'string')
      : [];
    const nextIndex = [
      cacheKey,
      ...safeIndex.filter((k) => k !== cacheKey),
    ];
    while (nextIndex.length > MAX_CACHED_FEEDS) {
      const evicted = nextIndex.pop();
      if (evicted) storage.removeItem(evicted);
    }
    storage.setItem(cacheKey, encodedLocal);
    storage.setItem(FEED_CACHE_INDEX_KEY, JSON.stringify(nextIndex));
  } catch {
    try {
      const rawIndex = storage.getItem(FEED_CACHE_INDEX_KEY);
      const index: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
      if (Array.isArray(index)) {
        for (const oldKey of index) {
          if (typeof oldKey === 'string') storage.removeItem(oldKey);
        }
      }
      storage.setItem(cacheKey, encodedLocal);
      storage.setItem(FEED_CACHE_INDEX_KEY, JSON.stringify([cacheKey]));
    } catch {
      // Non-fatal if storage is unavailable
    }
  }
}

export function clearFeedCache(): void {
  const storage = getStorageAdapter();
  if (storage) {
    try {
      const rawIndex = storage.getItem(FEED_CACHE_INDEX_KEY);
      if (rawIndex) {
        const index = JSON.parse(rawIndex) as string[];
        if (Array.isArray(index)) {
          for (const key of index) {
            if (typeof key === 'string') storage.removeItem(key);
          }
        }
        storage.removeItem(FEED_CACHE_INDEX_KEY);
      }
      const keysToDelete: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (
          k &&
          (k.startsWith(FEED_CACHE_PREFIX) || k.startsWith(LEGACY_CACHE_PREFIX))
        ) {
          keysToDelete.push(k);
        }
      }
      for (const k of keysToDelete) {
        storage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  }

  void openFeedDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
    }
  });
}
