import { formatLocalPrice } from '../data/countries';
import type { CountryInfo, ProductResult } from '../types';
import { sanitizePlainText } from './security';
import { enrichProductStoreComparisons } from './storeComparisons';

export const TAVILY_DAILY_CAP = 30;
export const SEARCH_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const TAVILY_QUOTA_KEY = 'pricehub_tavily_daily_usage_v1';
const TAVILY_SEARCH_CACHE_KEY = 'pricehub_search_cache_7d_v1';
const MAX_7D_SEARCH_CACHE_ENTRIES = 60;

interface TavilyDailyUsageRecord {
  date: string;
  count: number;
}

export interface SearchCache7dEntry {
  key: string;
  query: string;
  countryCode: string;
  currency: string;
  products: ProductResult[];
  fetchedAt: string;
  cachedAt: number;
}

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function buildSearchCacheKey(query: string, countryCode: string): string {
  const cleanQuery = sanitizePlainText(query, 100).toLowerCase();
  const cleanCountry = sanitizePlainText(countryCode, 4).toUpperCase() || 'US';
  return `${cleanQuery}::${cleanCountry}`;
}

export function getTavilyDailyQuotaStatus(): {
  date: string;
  used: number;
  remaining: number;
  cap: number;
  canCall: boolean;
} {
  const today = getTodayDateString();
  const storage = getStorage();
  if (!storage) {
    return {
      date: today,
      used: 0,
      remaining: TAVILY_DAILY_CAP,
      cap: TAVILY_DAILY_CAP,
      canCall: true,
    };
  }
  try {
    const raw = storage.getItem(TAVILY_QUOTA_KEY);
    if (!raw) {
      return {
        date: today,
        used: 0,
        remaining: TAVILY_DAILY_CAP,
        cap: TAVILY_DAILY_CAP,
        canCall: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<TavilyDailyUsageRecord>;
    const used =
      parsed.date === today && typeof parsed.count === 'number' && parsed.count >= 0
        ? Math.floor(parsed.count)
        : 0;
    const remaining = Math.max(0, TAVILY_DAILY_CAP - used);
    return {
      date: today,
      used,
      remaining,
      cap: TAVILY_DAILY_CAP,
      canCall: used < TAVILY_DAILY_CAP,
    };
  } catch {
    return {
      date: today,
      used: 0,
      remaining: TAVILY_DAILY_CAP,
      cap: TAVILY_DAILY_CAP,
      canCall: true,
    };
  }
}

export function recordTavilyDailyCall(serverUsedCount?: number): {
  used: number;
  remaining: number;
} {
  const today = getTodayDateString();
  const current = getTavilyDailyQuotaStatus();
  const nextCount =
    typeof serverUsedCount === 'number' && Number.isFinite(serverUsedCount)
      ? Math.max(current.used, Math.min(TAVILY_DAILY_CAP, Math.floor(serverUsedCount)))
      : Math.min(TAVILY_DAILY_CAP, current.used + 1);
  const storage = getStorage();
  if (storage) {
    try {
      const payload: TavilyDailyUsageRecord = { date: today, count: nextCount };
      storage.setItem(TAVILY_QUOTA_KEY, JSON.stringify(payload));
    } catch {
      // Non-fatal
    }
  }
  return {
    used: nextCount,
    remaining: Math.max(0, TAVILY_DAILY_CAP - nextCount),
  };
}

function readAll7dEntries(): Record<string, SearchCache7dEntry> {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(TAVILY_SEARCH_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SearchCache7dEntry>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const now = Date.now();
    const fresh: Record<string, SearchCache7dEntry> = {};
    for (const [k, entry] of Object.entries(parsed)) {
      if (
        entry &&
        typeof entry.cachedAt === 'number' &&
        now - entry.cachedAt <= SEARCH_CACHE_TTL_MS &&
        Array.isArray(entry.products) &&
        entry.products.length > 0
      ) {
        fresh[k] = entry;
      }
    }
    return fresh;
  } catch {
    return {};
  }
}

function adaptProductsToCountryCurrency(
  products: ProductResult[],
  sourceCurrency: string,
  targetCountry: CountryInfo
): ProductResult[] {
  if (!sourceCurrency || sourceCurrency.toUpperCase() === targetCountry.currency.toUpperCase()) {
    return products.map((p) => enrichProductStoreComparisons(p, targetCountry));
  }
  return products.map((p) =>
    enrichProductStoreComparisons(
      {
        ...p,
        offers: p.offers.map((o) => ({
          ...o,
          formattedPrice:
            o.formattedPrice ||
            formatLocalPrice(o.price, targetCountry.currency, targetCountry.currencySymbol),
        })),
      },
      targetCountry
    )
  );
}

export function read7DaySearchCache(
  query: string,
  targetCountry: CountryInfo
): SearchCache7dEntry | null {
  const cacheKey = buildSearchCacheKey(query, targetCountry.code);
  if (!cacheKey || cacheKey.startsWith('::')) return null;

  const all = readAll7dEntries();
  const hit = all[cacheKey];
  if (!hit) return null;

  if (hit.currency.toUpperCase() !== targetCountry.currency.toUpperCase()) {
    return null;
  }

  return {
    ...hit,
    products: adaptProductsToCountryCurrency(hit.products, hit.currency, targetCountry),
  };
}

export function write7DaySearchCache(
  query: string,
  country: CountryInfo,
  products: ProductResult[],
  fetchedAt?: string
): void {
  const cleanQuery = sanitizePlainText(query, 100).toLowerCase();
  if (!cleanQuery || !Array.isArray(products) || products.length === 0) return;

  const storage = getStorage();
  if (!storage) return;

  const cacheKey = buildSearchCacheKey(cleanQuery, country.code);
  const all = readAll7dEntries();

  all[cacheKey] = {
    key: cacheKey,
    query: cleanQuery,
    countryCode: country.code.toUpperCase(),
    currency: country.currency.toUpperCase(),
    products: products.slice(0, 24),
    fetchedAt: fetchedAt || new Date().toISOString(),
    cachedAt: Date.now(),
  };

  // Prune oldest beyond MAX_7D_SEARCH_CACHE_ENTRIES
  const sortedEntries = Object.entries(all).sort(
    (a, b) => b[1].cachedAt - a[1].cachedAt
  );
  const trimmed: Record<string, SearchCache7dEntry> = {};
  for (const [k, v] of sortedEntries.slice(0, MAX_7D_SEARCH_CACHE_ENTRIES)) {
    trimmed[k] = v;
  }

  try {
    storage.setItem(TAVILY_SEARCH_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Retry with fewer cached queries if quota exceeded
    try {
      const tiny: Record<string, SearchCache7dEntry> = {};
      for (const [k, v] of sortedEntries.slice(0, 12)) {
        tiny[k] = v;
      }
      storage.setItem(TAVILY_SEARCH_CACHE_KEY, JSON.stringify(tiny));
    } catch {
      // Non-fatal
    }
  }
}
