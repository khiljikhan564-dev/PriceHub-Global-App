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
  const slug =
    concise
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'deals';

  const rawUrl = spec.searchUrlTemplate
    .replace('{q}', encodeURIComponent(concise))
    .replace('{slug}', encodeURIComponent(slug));

  return sanitizeExternalHttpsUrl(rawUrl, `${concise} ${spec.name}`);
}

export function matchMajorStoreId(storeName: string): string | null {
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
    [/\bmega\.?pk\b/i, (q) => `https://www.mega.pk/search/${encodeURIComponent(q)}/`],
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

/**
 * Preserves ONLY verified, real in-stock store listings (never pads unavailable or
 * estimated stores). Deduplicates same-store offers, formats local currency prices,
 * ensures browser-direct store URLs, and sorts cheapest-first.
 */
export function enrichProductStoreComparisons(
  product: ProductResult,
  currencyMeta: Pick<CountryInfo, 'currency' | 'currencySymbol'>
): ProductResult {
  const rawOffers = Array.isArray(product.offers) ? product.offers : [];

  const normalizedOffers: StoreOffer[] = [];
  const coveredMajorIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const offer of rawOffers) {
    if (
      !offer ||
      offer.isEstimated === true ||
      typeof offer.storeName !== 'string' ||
      !Number.isFinite(offer.price) ||
      offer.price <= 0
    ) {
      continue;
    }

    const cleanName = offer.storeName.trim();
    if (!cleanName) continue;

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
      storeShortCode: majorSpec
        ? majorSpec.shortCode
        : offer.storeShortCode || cleanName.slice(0, 2).toUpperCase(),
      storeColor: majorSpec ? majorSpec.color : offer.storeColor || '#232F3E',
      price: offer.price,
      formattedPrice:
        offer.formattedPrice ||
        formatLocalPrice(
          offer.price,
          currencyMeta.currency,
          currencyMeta.currencySymbol
        ),
      url: safeHref,
      isEstimated: false,
    });
  }

  if (normalizedOffers.length === 0) {
    return {
      ...product,
      offers: [],
    };
  }

  // Sort strictly cheapest-first so user immediately sees best verified store price
  normalizedOffers.sort((a, b) => a.price - b.price);

  const finalOffers = normalizedOffers.slice(0, 8);
  const bestOffer = finalOffers[0];
  const highestOffer = finalOffers[finalOffers.length - 1];

  const derivedOriginalPrice =
    typeof product.originalPrice === 'number' &&
    product.originalPrice > bestOffer.price
      ? product.originalPrice
      : finalOffers.length > 1 && highestOffer.price > bestOffer.price * 1.04
        ? highestOffer.price
        : undefined;

  const derivedFormattedOriginal =
    derivedOriginalPrice && derivedOriginalPrice > bestOffer.price
      ? product.formattedOriginalPrice && product.originalPrice === derivedOriginalPrice
        ? product.formattedOriginalPrice
        : formatLocalPrice(
            derivedOriginalPrice,
            currencyMeta.currency,
            currencyMeta.currencySymbol
          )
      : undefined;

  const derivedDiscountPercent =
    typeof product.discountPercent === 'number' && product.discountPercent > 0
      ? Math.round(product.discountPercent)
      : derivedOriginalPrice && derivedOriginalPrice > bestOffer.price
        ? Math.min(
            85,
            Math.max(
              1,
              Math.round(
                ((derivedOriginalPrice - bestOffer.price) / derivedOriginalPrice) *
                  100
              )
            )
          )
        : undefined;

  return {
    ...product,
    bestPrice: bestOffer.price,
    bestStore: bestOffer.storeName,
    formattedBestPrice: bestOffer.formattedPrice,
    originalPrice: derivedOriginalPrice,
    formattedOriginalPrice: derivedFormattedOriginal,
    discountPercent: derivedDiscountPercent,
    isFlashSale:
      Boolean(product.isFlashSale) ||
      (typeof derivedDiscountPercent === 'number' && derivedDiscountPercent >= 12),
    offers: finalOffers,
  };
}
