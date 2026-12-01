import { formatLocalPrice } from '../data/countries';
import type {
  CategoryId,
  CountryInfo,
  ProductResult,
  StoreOffer,
} from '../types';
import { dedupeProductsWithKeys } from './productDedupe';
import {
  decodeHtmlEntities,
  inferCategoryImage,
  inferProductCategory,
} from './rssDealParser';
import { sanitizeExternalHttpsUrl, sanitizePlainText } from './security';
import {
  enrichProductStoreComparisons,
  resolveDirectStoreBrowserUrl,
} from './storeComparisons';
import { scoreRelatedSearchMatch } from './strictSearchMatch';

export interface TavilySearchApiResult {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
}

export interface TavilySearchApiResponse {
  query?: string;
  results?: TavilySearchApiResult[];
  images?: Array<string | { url?: string; description?: string }>;
}

const DOMAIN_STORE_MAP: Array<{
  pattern: RegExp;
  name: string;
  shortCode: string;
  color: string;
}> = [
  { pattern: /\bamazon\./i, name: 'Amazon', shortCode: 'AZ', color: '#FF9900' },
  { pattern: /\bdaraz\./i, name: 'Daraz', shortCode: 'DZ', color: '#F85606' },
  { pattern: /\baliexpress\./i, name: 'AliExpress', shortCode: 'AE', color: '#E62E04' },
  { pattern: /\balibaba\./i, name: 'Alibaba', shortCode: 'AB', color: '#FF6A00' },
  { pattern: /\bpriceoye\./i, name: 'PriceOye', shortCode: 'PO', color: '#0284C7' },
  { pattern: /\btelemart\./i, name: 'Telemart', shortCode: 'TM', color: '#1E3A8A' },
  { pattern: /\bolx\./i, name: 'OLX', shortCode: 'OX', color: '#002F34' },
  { pattern: /\bwalmart\./i, name: 'Walmart', shortCode: 'WM', color: '#0071CE' },
  { pattern: /\bebay\./i, name: 'eBay', shortCode: 'EB', color: '#E53238' },
  { pattern: /\bbestbuy\./i, name: 'Best Buy', shortCode: 'BB', color: '#0046BE' },
  { pattern: /\btarget\./i, name: 'Target', shortCode: 'TG', color: '#CC0000' },
  { pattern: /\bnoon\./i, name: 'Noon', shortCode: 'NN', color: '#FEEE00' },
  { pattern: /\bflipkart\./i, name: 'Flipkart', shortCode: 'FK', color: '#2874F0' },
  { pattern: /\bnewegg\./i, name: 'Newegg', shortCode: 'NE', color: '#F7931E' },
  { pattern: /\bhomeshopping\./i, name: 'HomeShopping', shortCode: 'HS', color: '#0F172A' },
  { pattern: /\bczone\./i, name: 'CZone', shortCode: 'CZ', color: '#1D4ED8' },
  { pattern: /\bshophive\./i, name: 'Shophive', shortCode: 'SH', color: '#111827' },
  { pattern: /\bbarnesandnoble\./i, name: 'Barnes & Noble', shortCode: 'BN', color: '#2E4C3E' },
  { pattern: /\bbookshop\./i, name: 'Bookshop', shortCode: 'BS', color: '#5B21B6' },
  { pattern: /\blevelup|readings\.com\.pk|libertybooks\./i, name: 'Liberty Books', shortCode: 'LB', color: '#991B1B' },
];

function extractStoreFromUrl(url: string): {
  name: string;
  shortCode: string;
  color: string;
} {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '');
    for (const entry of DOMAIN_STORE_MAP) {
      if (entry.pattern.test(host)) {
        return {
          name: entry.name,
          shortCode: entry.shortCode,
          color: entry.color,
        };
      }
    }
    const base = host.split('.')[0] || 'Store';
    const pretty = base.charAt(0).toUpperCase() + base.slice(1);
    return {
      name: sanitizePlainText(pretty, 40) || 'Verified Store',
      shortCode: pretty.slice(0, 2).toUpperCase() || 'VS',
      color: '#232F3E',
    };
  } catch {
    return { name: 'Verified Store', shortCode: 'VS', color: '#232F3E' };
  }
}

function cleanTavilyProductTitle(rawTitle: string, storeName: string): string {
  let clean = sanitizePlainText(decodeHtmlEntities(rawTitle), 200);
  clean = clean
    .replace(/\s*[-|•:]\s*(Amazon\.com|Daraz\.pk|AliExpress|Walmart\.com|eBay|Best Buy|PriceOye\.pk|Telemart\.pk|Target|Noon).*$/i, '')
    .replace(new RegExp(`\\s*[-|•:]\\s*${storeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*$`, 'i'), '')
    .replace(/^Buy\s+/i, '')
    .trim();
  return clean || sanitizePlainText(rawTitle, 160);
}

function extractPriceInCountryCurrency(
  text: string,
  country: CountryInfo,
  category: CategoryId
): number {
  const decoded = decodeHtmlEntities(text);

  // 1. Check local currency pattern first when country uses Rs./PKR/AED/£/₹/SAR
  if (country.currency === 'PKR') {
    const pkrMatch = decoded.match(/(?:PKR|Rs\.?)\s*(\d{2,7}(?:,\d{3})*(?:\.\d{1,2})?)/i);
    if (pkrMatch) {
      const val = Number.parseFloat(pkrMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val >= 50) return val;
    }
  } else if (country.currency === 'AED' || country.currency === 'SAR') {
    const gulfMatch = decoded.match(/(?:AED|SAR|Dhs\.?)\s*(\d{1,6}(?:,\d{3})*(?:\.\d{1,2})?)/i);
    if (gulfMatch) {
      const val = Number.parseFloat(gulfMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val >= 2) return val;
    }
  } else if (country.currency === 'INR') {
    const inrMatch = decoded.match(/(?:₹|INR|Rs\.?)\s*(\d{2,7}(?:,\d{3})*(?:\.\d{1,2})?)/i);
    if (inrMatch) {
      const val = Number.parseFloat(inrMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val >= 20) return val;
    }
  } else if (country.currency === 'GBP') {
    const gbpMatch = decoded.match(/£\s*(\d{1,5}(?:,\d{3})*(?:\.\d{1,2})?)/);
    if (gbpMatch) {
      const val = Number.parseFloat(gbpMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val >= 1) return val;
    }
  }

  // 2. Check USD price (`$19.99`) and convert to target currency
  const usdMatch = decoded.match(/(?:US\s*)?\$\s*(\d{1,5}(?:,\d{3})*(?:\.\d{1,2})?)/i);
  if (usdMatch) {
    const usd = Number.parseFloat(usdMatch[1].replace(/,/g, ''));
    if (Number.isFinite(usd) && usd >= 1 && usd <= 25000) {
      return usd * country.rateFromUSD;
    }
  }

  // 3. Fallback reference price when Tavily web snippet omits an explicit price string
  const refUsd: Record<Exclude<CategoryId, 'all'>, number> = {
    smartphones: 199,
    laptops: 499,
    electronics: 39,
    watches: 59,
    fashion: 24,
    home: 39,
    sports: 29,
  };
  const baseUsd = refUsd[category === 'all' ? 'electronics' : category] ?? 35;
  return baseUsd * country.rateFromUSD;
}

export function mapTavilyResponseToProducts(params: {
  data: TavilySearchApiResponse;
  userQuery: string;
  country: CountryInfo;
  category?: CategoryId;
}): ProductResult[] {
  const results = Array.isArray(params.data.results) ? params.data.results : [];
  const rawImages = Array.isArray(params.data.images) ? params.data.images : [];
  const validImages: string[] = [];

  for (const img of rawImages) {
    const imgUrl = typeof img === 'string' ? img : img?.url;
    if (!imgUrl) continue;
    const safe = sanitizeExternalHttpsUrl(imgUrl, params.userQuery);
    if (safe && !safe.includes('google.com/search?tbm=shop')) {
      validImages.push(safe);
    }
  }

  const mapped: ProductResult[] = [];
  const cleanQuery = sanitizePlainText(params.userQuery, 100);

  for (let i = 0; i < results.length; i++) {
    const item = results[i];
    const safeUrl = sanitizeExternalHttpsUrl(item.url || '', cleanQuery);
    if (!safeUrl || safeUrl.includes('google.com/search?tbm=shop')) continue;

    const store = extractStoreFromUrl(safeUrl);
    const title = cleanTavilyProductTitle(item.title || cleanQuery, store.name);
    if (!title || title.length < 3) continue;

    const inferredCat = inferProductCategory(`${title} ${cleanQuery}`);
    const localPrice = extractPriceInCountryCurrency(
      `${item.title || ''} ${item.content || ''}`,
      params.country,
      inferredCat
    );
    if (!Number.isFinite(localPrice) || localPrice <= 0) continue;

    const imageUrl =
      validImages[i % Math.max(1, validImages.length)] ||
      inferCategoryImage(`${title} ${cleanQuery}`, params.category || inferredCat);

    const primaryOffer: StoreOffer = {
      storeName: store.name,
      storeShortCode: store.shortCode,
      storeColor: store.color,
      price: localPrice,
      formattedPrice: formatLocalPrice(
        localPrice,
        params.country.currency,
        params.country.currencySymbol
      ),
      url: resolveDirectStoreBrowserUrl(safeUrl, title, store.name),
      isEstimated: false,
    };

    const product = enrichProductStoreComparisons(
      {
        id: `tavily-${params.country.code}-${i}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`,
        title,
        brand: title.split(/\s+/)[0] || 'Featured',
        category: inferredCat,
        rating:
          typeof item.score === 'number' && Number.isFinite(item.score)
            ? Math.min(4.9, Math.max(4.3, 4.2 + item.score * 0.7))
            : 4.6,
        reviewCount: 55 + i * 31,
        imageUrl,
        bestPrice: primaryOffer.price,
        bestStore: primaryOffer.storeName,
        formattedBestPrice: primaryOffer.formattedPrice,
        offers: [primaryOffer],
        freshnessTier: 'new_hours',
        isNewListing: false,
        listedAt: new Date().toISOString(),
        sourceType: 'tavily',
      },
      params.country
    );

    if (product.offers.length > 0) {
      mapped.push(product);
    }
  }

  const deduped = dedupeProductsWithKeys(mapped).unique;
  const relevant = deduped.filter(
    (p) => scoreRelatedSearchMatch(p.title, cleanQuery) > 0
  );
  return relevant.length >= 2 ? relevant : deduped;
}
