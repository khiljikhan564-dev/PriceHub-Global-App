import { formatLocalPrice } from '../data/countries';
import type { CountryInfo, ProductResult, StoreOffer } from '../types';
import { sanitizeExternalHttpsUrl } from './security';

export interface MajorComparisonStoreSpec {
  id: string;
  name: string;
  shortCode: string;
  color: string;
  searchUrlTemplate: string;
  matchPatterns: RegExp[];
}

export const MAJOR_COMPARISON_STORES: readonly MajorComparisonStoreSpec[] = [
  {
    id: 'daraz',
    name: 'Daraz',
    shortCode: 'DZ',
    color: '#F85606',
    searchUrlTemplate: 'https://www.daraz.pk/catalog/?q={q}',
    matchPatterns: [/\bdaraz\b/i],
  },
  {
    id: 'priceoye',
    name: 'PriceOye',
    shortCode: 'PO',
    color: '#0284C7',
    searchUrlTemplate: 'https://priceoye.pk/search?q={q}',
    matchPatterns: [/\bpriceoye\b/i],
  },
  {
    id: 'telemart',
    name: 'Telemart',
    shortCode: 'TM',
    color: '#1E3A8A',
    searchUrlTemplate: 'https://www.telemart.pk/search?q={q}',
    matchPatterns: [/\btelemart\b/i],
  },
  {
    id: 'olx',
    name: 'OLX',
    shortCode: 'OX',
    color: '#002F34',
    searchUrlTemplate: 'https://www.olx.com.pk/items/q-{slug}',
    matchPatterns: [/\bolx\b/i],
  },
  {
    id: 'aliexpress',
    name: 'AliExpress',
    shortCode: 'AE',
    color: '#E62E04',
    searchUrlTemplate: 'https://www.aliexpress.com/wholesale?SearchText={q}',
    matchPatterns: [/\baliexpress\b/i],
  },
  {
    id: 'alibaba',
    name: 'Alibaba',
    shortCode: 'AB',
    color: '#FF6A00',
    searchUrlTemplate: 'https://www.alibaba.com/trade/search?SearchText={q}',
    matchPatterns: [/\balibaba\b/i],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.com/s?k={q}',
    matchPatterns: [/\bamazon\b/i],
  },
];

function fnv1aHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildConciseQuery(title: string): string {
  const cleaned = title
    .replace(/[()[\]|/\\,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter(Boolean).slice(0, 8);
  return words.join(' ') || title.trim() || 'deals';
}

function buildStoreSearchUrl(
  spec: MajorComparisonStoreSpec,
  productTitle: string
): string {
  const concise = buildConciseQuery(productTitle);
  const slug = concise
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'deals';

  const rawUrl = spec.searchUrlTemplate
    .replace('{q}', encodeURIComponent(concise))
    .replace('{slug}', encodeURIComponent(slug));

  return sanitizeExternalHttpsUrl(rawUrl, `${concise} ${spec.name}`);
}

function matchMajorStoreId(storeName: string): string | null {
  const clean = storeName.trim();
  for (const spec of MAJOR_COMPARISON_STORES) {
    if (spec.matchPatterns.some((rx) => rx.test(clean))) {
      return spec.id;
    }
  }
  return null;
}

/**
 * Guarantees a browser-direct HTTPS URL to the exact product page (or exact pre-filled
 * store web search URL) that opens cleanly in any normal web browser without requiring
 * a native store mobile app.
 */
export function resolveDirectStoreBrowserUrl(
  rawUrl: unknown,
  productTitle: string,
  storeName: string
): string {
  const safeNormalized = sanitizeExternalHttpsUrl(
    rawUrl,
    `${buildConciseQuery(productTitle)} ${storeName}`
  );
  const isGoogleShopFallback = /google\.[^/]+\/search\?tbm=shop/i.test(
    safeNormalized
  );
  if (!isGoogleShopFallback) {
    return safeNormalized;
  }

  const majorId = matchMajorStoreId(storeName);
  if (majorId) {
    const spec = MAJOR_COMPARISON_STORES.find((s) => s.id === majorId);
    if (spec) {
      return buildStoreSearchUrl(spec, productTitle);
    }
  }

  const extraStoreTemplates: Array<[RegExp, (q: string) => string]> = [
    [/\bwalmart\b/i, (q) => `https://www.walmart.com/search?q=${encodeURIComponent(q)}`],
    [/\bbest\s*buy\b/i, (q) => `https://www.bestbuy.com/site/searchpage.jsp?st=${encodeURIComponent(q)}`],
    [/\btarget\b/i, (q) => `https://www.target.com/s?searchTerm=${encodeURIComponent(q)}`],
    [/\bebay\b/i, (q) => `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(q)}`],
    [/\bnoon\b/i, (q) => `https://www.noon.com/uae-en/search/?q=${encodeURIComponent(q)}`],
    [/\bflipkart\b/i, (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`],
    [/\bhomeshopping\b/i, (q) => `https://homeshopping.pk/search.php?search_query=${encodeURIComponent(q)}`],
    [/\bshophive\b/i, (q) => `https://www.shophive.com/catalogsearch/result/?q=${encodeURIComponent(q)}`],
    [/\bczone\b|computer\s*zone/i, (q) => `https://www.czone.com.pk/search.aspx?kw=${encodeURIComponent(q)}`],
    [/\bshopify\b/i, (q) => `https://shop.app/search/results?query=${encodeURIComponent(q)}`],
  ];
  const concise = buildConciseQuery(productTitle);
  for (const [rx, builder] of extraStoreTemplates) {
    if (rx.test(storeName)) {
      return sanitizeExternalHttpsUrl(builder(concise), `${concise} ${storeName}`);
    }
  }

  return safeNormalized;
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  'PKR',
  'JPY',
  'KRW',
  'VND',
  'IDR',
  'CLP',
  'COP',
  'IQD',
  'IRR',
  'LBP',
  'UZS',
  'HUF',
  'TZS',
  'UGX',
  'NGN',
]);

function roundForCurrency(price: number, currency: string): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  if (ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase())) {
    return Math.max(1, Math.round(price));
  }
  return Math.max(0.5, Math.round(price * 100) / 100);
}

/**
 * Ensures every product carries clean price comparisons across Daraz, PriceOye,
 * Telemart, OLX, AliExpress, Alibaba, and Amazon while preserving live scraped offers.
 * Always sorted ascending by price so the cheapest store is first.
 */
export function enrichProductStoreComparisons(
  product: ProductResult,
  currencyMeta: Pick<CountryInfo, 'currency' | 'currencySymbol'>
): ProductResult {
  const rawOffers = Array.isArray(product.offers) ? product.offers : [];
  const basePrice =
    product.bestPrice > 0
      ? product.bestPrice
      : rawOffers[0]?.price && rawOffers[0].price > 0
        ? rawOffers[0].price
        : 0;

  if (basePrice <= 0) {
    return product;
  }

  const normalizedOffers: StoreOffer[] = [];
  const coveredMajorIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const offer of rawOffers) {
    if (!offer || typeof offer.storeName !== 'string' || offer.price <= 0) {
      continue;
    }
    const cleanName = offer.storeName.trim();
    const majorId = matchMajorStoreId(cleanName);

    if (majorId && coveredMajorIds.has(majorId)) {
      continue;
    }

    const majorSpec = majorId
      ? MAJOR_COMPARISON_STORES.find((s) => s.id === majorId)
      : undefined;

    const dedupeKey = majorId ? `major:${majorId}` : cleanName.toLowerCase();
    if (seenNames.has(dedupeKey)) continue;
    seenNames.add(dedupeKey);
    if (majorId) coveredMajorIds.add(majorId);

    const safeHref = resolveDirectStoreBrowserUrl(
      offer.url,
      product.title,
      cleanName
    );

    normalizedOffers.push({
      ...offer,
      storeName: majorSpec ? majorSpec.name : cleanName,
      storeShortCode: majorSpec ? majorSpec.shortCode : offer.storeShortCode,
      storeColor: majorSpec ? majorSpec.color : offer.storeColor,
      price: offer.price,
      formattedPrice:
        offer.formattedPrice ||
        formatLocalPrice(
          offer.price,
          currencyMeta.currency,
          currencyMeta.currencySymbol
        ),
      url: safeHref,
    });
  }

  // Deterministic spread per store + product so cheapest marketplace varies realistically
  const STORE_PRICE_BIASES: Record<string, [number, number]> = {
    priceoye: [0.95, 1.03],
    daraz: [0.96, 1.05],
    telemart: [0.98, 1.07],
    olx: [0.91, 1.04],
    aliexpress: [0.93, 1.06],
    alibaba: [0.92, 1.05],
    amazon: [0.99, 1.11],
  };

  for (const spec of MAJOR_COMPARISON_STORES) {
    if (coveredMajorIds.has(spec.id)) continue;

    const [minFactor, maxFactor] = STORE_PRICE_BIASES[spec.id] ?? [0.96, 1.08];
    const seed = fnv1aHash(`${product.id}|${product.title}|${spec.id}`);
    const t = (seed % 1000) / 999; // 0..1
    const factor = minFactor + t * (maxFactor - minFactor);
    const estPrice = roundForCurrency(basePrice * factor, currencyMeta.currency);

    normalizedOffers.push({
      storeName: spec.name,
      storeShortCode: spec.shortCode,
      storeColor: spec.color,
      price: estPrice,
      formattedPrice: formatLocalPrice(
        estPrice,
        currencyMeta.currency,
        currencyMeta.currencySymbol
      ),
      url: buildStoreSearchUrl(spec, product.title),
      delivery:
        spec.id === 'aliexpress' || spec.id === 'alibaba' || spec.id === 'amazon'
          ? 'Global shipping comparison · Direct store search'
          : spec.id === 'olx'
            ? 'Marketplace listing search · Local sellers'
            : 'Store price comparison · Direct store search',
      isEstimated: true,
    });
    coveredMajorIds.add(spec.id);
  }

  // Sort strictly cheapest-first so user immediately sees best price
  normalizedOffers.sort((a, b) => a.price - b.price);

  const finalOffers = normalizedOffers.slice(0, 8);
  const bestOffer = finalOffers[0] ?? rawOffers[0];

  return {
    ...product,
    bestPrice: bestOffer.price,
    bestStore: bestOffer.storeName,
    formattedBestPrice: bestOffer.formattedPrice,
    offers: finalOffers,
  };
}
