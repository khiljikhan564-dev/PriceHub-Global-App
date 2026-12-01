import { getFallbackCatalogProducts } from '../data/fallbackCatalog';
import type {
  CategoryId,
  CountryInfo,
  LanguageCode,
  ProductResult,
  SearchResponse,
} from '../types';
import { dedupeProductsWithKeys } from './productDedupe';
import {
  buildKeywordStoreComparisonFallback,
  fetchDummyJsonProducts,
  fetchZeroCostRssHomeDeals,
} from './rssDealParser';
import { sanitizePlainText } from './security';
import {
  mapTavilyResponseToProducts,
  type TavilySearchApiResponse,
} from './tavilyParser';
import {
  getTavilyDailyQuotaStatus,
  read7DaySearchCache,
  recordTavilyDailyCall,
  TAVILY_DAILY_CAP,
  write7DaySearchCache,
} from './tavilyQuotaAndCache';

function isRealApiKey(val: unknown): string {
  const clean = String(val || '').trim();
  if (!clean || clean === 'MY_TAVILY_API_KEY' || clean === 'MY_VITE_TAVILY_API_KEY') {
    return '';
  }
  return clean;
}

function readClientTavilyKey(): string {
  try {
    const viteVal = isRealApiKey(import.meta.env.VITE_TAVILY_API_KEY);
    if (viteVal) return viteVal;
  } catch {
    // Ignore
  }
  try {
    const procVite = isRealApiKey(process.env.VITE_TAVILY_API_KEY);
    if (procVite) return procVite;
  } catch {
    // process may be undefined in plain browser runtimes
  }
  try {
    const procKey = isRealApiKey(process.env.TAVILY_API_KEY);
    if (procKey) return procKey;
  } catch {
    // process may be undefined in plain browser runtimes
  }
  return '';
}

async function fetchViaClientTavily(params: {
  apiKey: string;
  userQuery: string;
  country: CountryInfo;
  category: CategoryId;
}): Promise<{
  products: ProductResult[];
  diagnostic?: SearchResponse['diagnostics'];
}> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9500);
  const tavilyQuery = `buy ${params.userQuery} price ${params.country.name}`;

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: params.apiKey,
        query: tavilyQuery,
        include_images: true,
        search_depth: 'basic',
        max_results: 8,
      }),
      signal: controller.signal,
    });

    const quotaAfter = recordTavilyDailyCall();

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      const msg = `Tavily Search returned HTTP ${res.status}: ${errText.slice(0, 180)}`;
      console.error(`[Tavily Search] ${msg}`);
      return {
        products: [],
        diagnostic: {
          provider: 'tavily',
          status: res.status,
          message: msg,
          tavilyUsedToday: quotaAfter.used,
          tavilyDailyCap: TAVILY_DAILY_CAP,
        },
      };
    }

    const json = (await res.json()) as TavilySearchApiResponse;
    const products = mapTavilyResponseToProducts({
      data: json,
      userQuery: params.userQuery,
      country: params.country,
      category: params.category,
    });

    return {
      products,
      diagnostic: {
        provider: 'tavily',
        status: 200,
        tavilyUsedToday: quotaAfter.used,
        tavilyDailyCap: TAVILY_DAILY_CAP,
      },
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[Tavily Search] Request failed: ${errMsg}`);
    const qStatus = getTavilyDailyQuotaStatus();
    return {
      products: [],
      diagnostic: {
        provider: 'tavily',
        message: errMsg,
        tavilyUsedToday: qStatus.used,
        tavilyDailyCap: TAVILY_DAILY_CAP,
      },
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Direct browser-side shopping handler (used on static deployments or when backend is unavailable):
 * - Home / Category / 5m Auto-Refresh: 100% free public RSS feeds + DummyJSON (0 Tavily credits).
 * - Manual User Search: 7-day localStorage cache first -> 30-call/day capped Tavily Search ->
 *   free DummyJSON + catalog + direct store comparison fallback.
 */
export async function fetchDirectClientShopping(params: {
  query: string;
  country: CountryInfo;
  category: CategoryId;
  language: LanguageCode;
  page: number;
  lite?: boolean;
  userSearch?: boolean;
}): Promise<SearchResponse> {
  const cleanQuery = sanitizePlainText(params.query, 100);

  // 1. HOME / CATEGORY / AUTO-REFRESH -> 0 Tavily credits! Free RSS + DummyJSON + 3-7 day catalog
  if (!cleanQuery) {
    const rssDeals = await fetchZeroCostRssHomeDeals({
      country: params.country,
      category: params.category,
      page: params.page,
      isBrowser: true,
    });

    const catalogFallback = getFallbackCatalogProducts({
      country: params.country,
      category: params.category,
      query: '',
      page: params.page,
      pageSize: 16,
    });

    const merged = dedupeProductsWithKeys([
      ...rssDeals,
      ...catalogFallback.products,
    ]).unique;

    if (params.page === 1) {
      merged.sort((a, b) => a.bestPrice - b.bestPrice);
    }

    return {
      query: 'Zero-Cost Live RSS Deals',
      countryCode: params.country.code,
      countryName: params.country.name,
      currency: params.country.currency,
      page: params.page,
      hasMore: catalogFallback.hasMore || rssDeals.length >= 6,
      products: merged,
      fetchedAt: new Date().toISOString(),
      diagnostics: {
        provider: 'rss_free',
        tavilyUsedToday: getTavilyDailyQuotaStatus().used,
        tavilyDailyCap: TAVILY_DAILY_CAP,
      },
    };
  }

  // 2. USER SEARCH -> Check 7-day search cache first (0 credits!)
  if (params.page === 1) {
    const cached7d = read7DaySearchCache(cleanQuery, params.country);
    if (cached7d && cached7d.products.length > 0) {
      const qStatus = getTavilyDailyQuotaStatus();
      return {
        query: cleanQuery,
        countryCode: params.country.code,
        countryName: params.country.name,
        currency: params.country.currency,
        page: 1,
        hasMore: true,
        products: cached7d.products,
        fetchedAt: cached7d.fetchedAt,
        diagnostics: {
          provider: 'cache_7d',
          cacheHit: true,
          tavilyUsedToday: qStatus.used,
          tavilyDailyCap: TAVILY_DAILY_CAP,
        },
      };
    }
  }

  // 3. Call Tavily ONLY on manual page-1 user search within strict 30-calls/day cap
  let liveProducts: ProductResult[] = [];
  let diagnostics: SearchResponse['diagnostics'];
  const quotaStatus = getTavilyDailyQuotaStatus();
  const tavilyKey = readClientTavilyKey();

  if (params.userSearch && params.page === 1) {
    if (!quotaStatus.canCall) {
      diagnostics = {
        provider: 'tavily_capped',
        status: 429,
        message: `Daily Tavily budget (${TAVILY_DAILY_CAP}/day) reached; serving multi-store comparison fallback.`,
        tavilyUsedToday: quotaStatus.used,
        tavilyDailyCap: TAVILY_DAILY_CAP,
      };
      console.warn(`[Tavily Search] ${diagnostics.message}`);
    } else if (!tavilyKey) {
      diagnostics = {
        provider: 'tavily_unconfigured',
        message: 'TAVILY_API_KEY / VITE_TAVILY_API_KEY not configured; serving multi-store comparison fallback.',
        tavilyUsedToday: quotaStatus.used,
        tavilyDailyCap: TAVILY_DAILY_CAP,
      };
    } else {
      const tavilyRes = await fetchViaClientTavily({
        apiKey: tavilyKey,
        userQuery: cleanQuery,
        country: params.country,
        category: params.category,
      });
      liveProducts = tavilyRes.products;
      diagnostics = tavilyRes.diagnostic;
    }
  }

  // 4. Supplement with free DummyJSON search + built-in catalog + never-empty store comparison cards
  const [dummyMatches, catalogFallback] = await Promise.all([
    liveProducts.length < 6
      ? fetchDummyJsonProducts({
          country: params.country,
          query: cleanQuery,
          page: params.page,
          limit: 12,
        })
      : Promise.resolve([]),
    Promise.resolve(
      getFallbackCatalogProducts({
        country: params.country,
        category: params.category,
        query: cleanQuery,
        page: params.page,
        pageSize: 16,
      })
    ),
  ]);

  let combined = [...liveProducts, ...dummyMatches, ...catalogFallback.products];
  if (combined.length < 4 && params.page === 1) {
    combined = [
      ...combined,
      ...buildKeywordStoreComparisonFallback({
        query: cleanQuery,
        country: params.country,
        count: 4,
      }),
    ];
  }

  const merged = dedupeProductsWithKeys(combined).unique;

  if (params.page === 1 && merged.length > 0) {
    write7DaySearchCache(cleanQuery, params.country, merged);
  }

  return {
    query: cleanQuery,
    countryCode: params.country.code,
    countryName: params.country.name,
    currency: params.country.currency,
    page: params.page,
    hasMore: catalogFallback.hasMore || merged.length >= 6,
    products: merged,
    fetchedAt: new Date().toISOString(),
    diagnostics,
  };
}
