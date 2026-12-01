import { formatLocalPrice } from '../data/countries';
import { getFallbackCatalogProducts } from '../data/fallbackCatalog';
import type {
  CategoryId,
  CountryInfo,
  LanguageCode,
  ProductResult,
  SearchResponse,
  StoreOffer,
} from '../types';
import { dedupeProductsWithKeys } from './productDedupe';
import { sanitizeExternalHttpsUrl, sanitizePlainText } from './security';
import {
  enrichProductStoreComparisons,
  resolveDirectStoreBrowserUrl,
} from './storeComparisons';
import { scoreRelatedSearchMatch } from './strictSearchMatch';

function readEnvKey(name: 'SERPAPI_API_KEY' | 'SERPER_API_KEY'): string {
  let val = '';
  try {
    if (name === 'SERPAPI_API_KEY') {
      val =
        (typeof process !== 'undefined' && process.env?.SERPAPI_API_KEY) ||
        import.meta.env?.VITE_SERPAPI_KEY ||
        '';
    } else {
      val =
        (typeof process !== 'undefined' && process.env?.SERPER_API_KEY) ||
        import.meta.env?.VITE_SERPER_API_KEY ||
        '';
    }
  } catch {
    val = '';
  }
  const clean = String(val || '').trim();
  if (
    !clean ||
    clean === 'MY_SERPAPI_API_KEY' ||
    clean === 'MY_SERPER_API_KEY'
  ) {
    return '';
  }
  return clean;
}

function parseNumericPrice(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;
  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  const normalized =
    lastComma > lastDot && cleaned.length - lastComma <= 3
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned.replace(/,/g, '');
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

const DEFAULT_CATEGORY_IMAGES: Record<string, string> = {
  smartphones: '/src/assets/images/catalog_smartphones_1796120276306.jpg',
  laptops: '/src/assets/images/catalog_laptops_1796120276841.jpg',
  electronics: '/src/assets/images/catalog_audio_earbuds_1796120275892.jpg',
  watches: '/src/assets/images/catalog_smartwatches_1796120277628.jpg',
  fashion: '/src/assets/images/catalog_fashion_sneakers_1796120277801.jpg',
  tshirts: '/src/assets/images/catalog_tshirt_apparel_1796121474531.jpg',
  sports: '/src/assets/images/prod_fashion_sneakers_1795863636772.jpg',
  home: '/src/assets/images/catalog_home_appliances_1796120278793.jpg',
};

function inferCategoryImage(title: string, category: CategoryId): string {
  const lower = title.toLowerCase();
  if (/t[-\s]*shirt|tee\b|shirt|polo|hoodie|cotton/i.test(lower)) {
    return DEFAULT_CATEGORY_IMAGES.tshirts;
  }
  if (/iphone|galaxy\s*s|pixel|redmi|xiaomi|oneplus|phone/i.test(lower)) {
    return DEFAULT_CATEGORY_IMAGES.smartphones;
  }
  if (/macbook|laptop|thinkpad|ideapad|vivobook|xps|pavilion|nitro|rog/i.test(lower)) {
    return DEFAULT_CATEGORY_IMAGES.laptops;
  }
  if (/watch|smartwatch|g-shock|casio|garmin/i.test(lower)) {
    return DEFAULT_CATEGORY_IMAGES.watches;
  }
  if (/shoe|sneaker|jacket|nike|adidas|new\s*balance/i.test(lower)) {
    return DEFAULT_CATEGORY_IMAGES.fashion;
  }
  if (/fryer|coffee|espresso|vacuum|dyson|philips|nespresso|kitchen/i.test(lower)) {
    return DEFAULT_CATEGORY_IMAGES.home;
  }
  if (category !== 'all' && DEFAULT_CATEGORY_IMAGES[category]) {
    return DEFAULT_CATEGORY_IMAGES[category];
  }
  return DEFAULT_CATEGORY_IMAGES.electronics;
}

function buildEffectiveQuery(query: string, category: CategoryId, page: number): string {
  const clean = sanitizePlainText(query, 100);
  if (clean) return clean;
  const presets: Record<CategoryId, string[]> = {
    all: [
      'cotton t-shirt deal wireless earbuds flash sale',
      'budget smartwatch power bank running shoes discount',
      'air fryer smartphone headphones budget sale',
    ],
    smartphones: ['Samsung Galaxy iPhone Xiaomi smartphone deals', 'Google Pixel OnePlus 5G phone'],
    laptops: ['MacBook Air HP Pavilion Dell XPS laptop', 'Lenovo Asus ROG gaming laptop'],
    electronics: ['AirPods Pro Sony WH-1000XM5 Anker JBL earbuds', 'iPad Logitech wireless electronics'],
    watches: ['Apple Watch Samsung Galaxy Watch Casio G-Shock', 'Garmin smartwatch chronograph'],
    fashion: ['cotton t-shirt Nike Air Max Adidas sneakers', 'oversized tee polo shirt jacket'],
    home: ['Philips air fryer Nespresso Dyson vacuum', 'Xiaomi robot vacuum kitchen appliance'],
    sports: ['Nike running shoes Yonex badminton gym dumbbells', 'Garmin fitness gear'],
  };
  const pool = presets[category] || presets.all;
  return pool[(page - 1) % pool.length];
}

function toSerpApiGl(countryCode: string): string {
  const lower = countryCode.toLowerCase();
  if (lower === 'gb') return 'uk';
  return lower || 'us';
}

async function fetchViaClientSerpApi(params: {
  apiKey: string;
  query: string;
  country: CountryInfo;
  category: CategoryId;
  language: LanguageCode;
  page: number;
}): Promise<ProductResult[]> {
  const searchQuery = buildEffectiveQuery(params.query, params.category, params.page);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9500);
  const gl = toSerpApiGl(params.country.code);
  const hl = (params.language || 'en').toLowerCase();
  const start = Math.max(0, (params.page - 1) * 20);

  try {
    const endpoint = `https://serpapi.com/search.json?engine=google_shopping&q=${encodeURIComponent(
      searchQuery
    )}&gl=${encodeURIComponent(gl)}&hl=${encodeURIComponent(hl)}&start=${start}&api_key=${encodeURIComponent(
      params.apiKey
    )}`;
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      shopping_results?: Array<{
        title?: string;
        source?: string;
        link?: string;
        product_link?: string;
        price?: string;
        extracted_price?: number;
        old_price?: string;
        extracted_old_price?: number;
        thumbnail?: string;
        rating?: number;
        reviews?: number;
        product_id?: string;
        delivery?: string;
      }>;
    };

    const items = Array.isArray(data.shopping_results) ? data.shopping_results : [];
    const results: ProductResult[] = [];
    const cleanQuery = sanitizePlainText(params.query, 100);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const title = sanitizePlainText(item.title, 200);
      const source = sanitizePlainText(item.source, 80);
      const rawPriceStr = sanitizePlainText(item.price, 40);
      const parsedNum =
        typeof item.extracted_price === 'number' && item.extracted_price > 0
          ? item.extracted_price
          : parseNumericPrice(rawPriceStr);
      if (!title || !source || parsedNum <= 0) continue;
      if (/\/mo\b|per\s*month/i.test(rawPriceStr)) continue;

      if (cleanQuery && scoreRelatedSearchMatch(title, cleanQuery) <= 0) {
        continue;
      }

      const needsUsdConversion =
        params.country.currency !== 'USD' && rawPriceStr.includes('$');
      const localPrice = needsUsdConversion
        ? parsedNum * params.country.rateFromUSD
        : parsedNum;
      const formatted = formatLocalPrice(
        localPrice,
        params.country.currency,
        params.country.currencySymbol
      );

      const rawOldNum =
        typeof item.extracted_old_price === 'number' && item.extracted_old_price > 0
          ? item.extracted_old_price
          : parseNumericPrice(item.old_price);
      const localOldPrice =
        rawOldNum > parsedNum
          ? needsUsdConversion
            ? rawOldNum * params.country.rateFromUSD
            : rawOldNum
          : undefined;

      const rawThumb = item.thumbnail;
      const safeImage = rawThumb
        ? sanitizeExternalHttpsUrl(rawThumb, title)
        : inferCategoryImage(title, params.category);
      const imageUrl = safeImage.includes('google.com/search?tbm=shop')
        ? inferCategoryImage(title, params.category)
        : safeImage;

      const directStoreUrl = resolveDirectStoreBrowserUrl(
        item.link || item.product_link,
        title,
        source
      );

      const offer: StoreOffer = {
        storeName: source,
        storeShortCode: source.slice(0, 2).toUpperCase(),
        storeColor: '#232F3E',
        price: localPrice,
        formattedPrice: formatted,
        url: directStoreUrl,
        delivery: item.delivery ? sanitizePlainText(item.delivery, 60) : undefined,
        isEstimated: false,
      };

      const product = enrichProductStoreComparisons(
        {
          id: `client-serpapi-${params.country.code}-p${params.page}-${i}-${item.product_id || 'x'}`,
          title,
          brand: title.split(/\s+/)[0] || 'Featured',
          category: params.category === 'all' ? 'shopping' : params.category,
          rating:
            typeof item.rating === 'number' && Number.isFinite(item.rating)
              ? Math.min(5, Math.max(1, item.rating))
              : 4.6,
          reviewCount:
            typeof item.reviews === 'number' && item.reviews > 0
              ? item.reviews
              : 0,
          imageUrl,
          bestPrice: offer.price,
          bestStore: offer.storeName,
          formattedBestPrice: offer.formattedPrice,
          originalPrice: localOldPrice,
          isFlashSale: Boolean(
            localOldPrice && localOldPrice >= localPrice * 1.15
          ),
          offers: [offer],
          freshnessTier: params.page === 1 && i < 4 ? 'new_minutes' : 'recent_days',
          isNewListing: params.page === 1 && i < 4,
          listedAt: new Date().toISOString(),
        },
        params.country
      );

      if (product.offers.length >= 1) {
        results.push(product);
      }
    }

    return dedupeProductsWithKeys(results).unique;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchViaClientSerper(params: {
  apiKey: string;
  query: string;
  country: CountryInfo;
  category: CategoryId;
  language: LanguageCode;
  page: number;
}): Promise<ProductResult[]> {
  const searchQuery = buildEffectiveQuery(params.query, params.category, params.page);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch('https://google.serper.dev/shopping', {
      method: 'POST',
      headers: {
        'X-API-KEY': params.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: searchQuery,
        gl: params.country.code.toLowerCase(),
        hl: params.language || 'en',
        num: 24,
        page: params.page > 1 ? params.page : undefined,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      shopping?: Array<{
        title?: string;
        source?: string;
        link?: string;
        price?: string;
        imageUrl?: string;
        rating?: number;
        ratingCount?: number;
        productId?: string;
        delivery?: string;
      }>;
    };
    const items = Array.isArray(data.shopping) ? data.shopping : [];
    const results: ProductResult[] = [];
    const cleanQuery = sanitizePlainText(params.query, 100);

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const title = sanitizePlainText(item.title, 200);
      const source = sanitizePlainText(item.source, 80);
      const rawPriceStr = sanitizePlainText(item.price, 40);
      const parsedNum = parseNumericPrice(rawPriceStr);
      if (!title || !source || parsedNum <= 0) continue;
      if (/\/mo\b|per\s*month/i.test(rawPriceStr)) continue;
      if (cleanQuery && scoreRelatedSearchMatch(title, cleanQuery) <= 0) continue;

      const needsUsdConversion =
        params.country.currency !== 'USD' && rawPriceStr.includes('$');
      const localPrice = needsUsdConversion
        ? parsedNum * params.country.rateFromUSD
        : parsedNum;
      const formatted = formatLocalPrice(
        localPrice,
        params.country.currency,
        params.country.currencySymbol
      );

      const safeImage = item.imageUrl
        ? sanitizeExternalHttpsUrl(item.imageUrl, title)
        : inferCategoryImage(title, params.category);
      const imageUrl =
        safeImage.includes('google.com/search?tbm=shop')
          ? inferCategoryImage(title, params.category)
          : safeImage;

      const offer: StoreOffer = {
        storeName: source,
        storeShortCode: source.slice(0, 2).toUpperCase(),
        storeColor: '#232F3E',
        price: localPrice,
        formattedPrice: formatted,
        url: resolveDirectStoreBrowserUrl(item.link, title, source),
        delivery: item.delivery ? sanitizePlainText(item.delivery, 60) : undefined,
        isEstimated: false,
      };

      const product = enrichProductStoreComparisons(
        {
          id: `client-serper-${params.country.code}-p${params.page}-${i}-${item.productId || 'x'}`,
          title,
          brand: title.split(/\s+/)[0] || 'Featured',
          category: params.category === 'all' ? 'shopping' : params.category,
          rating:
            typeof item.rating === 'number' && Number.isFinite(item.rating)
              ? Math.min(5, Math.max(1, item.rating))
              : 4.6,
          reviewCount:
            typeof item.ratingCount === 'number' && item.ratingCount > 0
              ? item.ratingCount
              : 0,
          imageUrl,
          bestPrice: offer.price,
          bestStore: offer.storeName,
          formattedBestPrice: offer.formattedPrice,
          offers: [offer],
          freshnessTier: params.page === 1 && i < 4 ? 'new_hours' : 'recent_days',
          isNewListing: params.page === 1 && i < 4,
          listedAt: new Date().toISOString(),
        },
        params.country
      );

      if (product.offers.length >= 1) {
        results.push(product);
      }
    }
    return dedupeProductsWithKeys(results).unique;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Direct client-side live shopping fetch via SerpApi Google Shopping (or Serper),
 * with strict query-accurate fallback catalog when API keys are unconfigured or rate-limited.
 */
export async function fetchDirectClientShopping(params: {
  query: string;
  country: CountryInfo;
  category: CategoryId;
  language: LanguageCode;
  page: number;
  lite?: boolean;
}): Promise<SearchResponse> {
  const serpApiKey = readEnvKey('SERPAPI_API_KEY');
  const serperKey = readEnvKey('SERPER_API_KEY');

  let liveProducts: ProductResult[] = [];
  if (serpApiKey) {
    liveProducts = await fetchViaClientSerpApi({
      apiKey: serpApiKey,
      query: params.query,
      country: params.country,
      category: params.category,
      language: params.language,
      page: params.page,
    });
  }

  if (liveProducts.length < 4 && serperKey && !params.lite) {
    const serperProducts = await fetchViaClientSerper({
      apiKey: serperKey,
      query: params.query,
      country: params.country,
      category: params.category,
      language: params.language,
      page: params.page,
    });
    liveProducts = dedupeProductsWithKeys([...liveProducts, ...serperProducts]).unique;
  }

  const catalogFallback = getFallbackCatalogProducts({
    country: params.country,
    category: params.category,
    query: params.query,
    page: params.page,
    pageSize: 18,
  });

  // Only merge catalog fallback when live results need supplementation (strictly query-matched)
  const combinedSource =
    liveProducts.length >= 8
      ? liveProducts
      : [...liveProducts, ...catalogFallback.products];

  const merged = dedupeProductsWithKeys(combinedSource).unique;

  return {
    query: params.query || 'Verified Live Deals',
    countryCode: params.country.code,
    countryName: params.country.name,
    currency: params.country.currency,
    page: params.page,
    hasMore: catalogFallback.hasMore || liveProducts.length >= 8,
    products: merged,
    fetchedAt: new Date().toISOString(),
  };
}
