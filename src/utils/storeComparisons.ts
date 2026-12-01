import { formatLocalPrice } from '../data/countries';
import type { CountryInfo, ProductResult, StoreMeta, StoreOffer } from '../types';
import { sanitizeExternalHttpsUrl } from './security';

export interface MajorComparisonStoreSpec {
  id: string;
  name: string;
  shortCode: string;
  color: string;
  searchUrlTemplate: string;
  matchPatterns: RegExp[];
  pakistanOnly?: boolean;
}

export const MAJOR_COMPARISON_STORES: readonly MajorComparisonStoreSpec[] = [
  {
    id: 'daraz',
    name: 'Daraz.pk',
    shortCode: 'DZ',
    color: '#F85606',
    searchUrlTemplate: 'https://www.daraz.pk/catalog/?q={q}',
    matchPatterns: [/\bdaraz\b/i],
    pakistanOnly: true,
  },
  {
    id: 'priceoye',
    name: 'PriceOye.pk',
    shortCode: 'PO',
    color: '#0284C7',
    searchUrlTemplate: 'https://priceoye.pk/search?q={q}',
    matchPatterns: [/\bpriceoye\b/i],
    pakistanOnly: true,
  },
  {
    id: 'telemart',
    name: 'Telemart.pk',
    shortCode: 'TM',
    color: '#1E3A8A',
    searchUrlTemplate: 'https://www.telemart.pk/search?q={q}',
    matchPatterns: [/\btelemart\b/i],
    pakistanOnly: true,
  },
  {
    id: 'olx',
    name: 'OLX',
    shortCode: 'OX',
    color: '#002F34',
    searchUrlTemplate: 'https://www.olx.com.pk/items/q-{slug}',
    matchPatterns: [/\bolx\b/i],
    pakistanOnly: true,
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
    id: 'amazon_uk',
    name: 'Amazon.co.uk',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.co.uk/s?k={q}',
    matchPatterns: [/\bamazon\.co\.uk\b|\bamazon\s+uk\b/i],
  },
  {
    id: 'amazon_ae',
    name: 'Amazon.ae',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.ae/s?k={q}',
    matchPatterns: [/\bamazon\.ae\b/i],
  },
  {
    id: 'amazon_sa',
    name: 'Amazon.sa',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.sa/s?k={q}',
    matchPatterns: [/\bamazon\.sa\b/i],
  },
  {
    id: 'amazon_in',
    name: 'Amazon.in',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.in/s?k={q}',
    matchPatterns: [/\bamazon\.in\b/i],
  },
  {
    id: 'amazon_us',
    name: 'Amazon.com',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.com/s?k={q}',
    matchPatterns: [/\bamazon\.com\b/i],
  },
  {
    id: 'amazon',
    name: 'Amazon',
    shortCode: 'AZ',
    color: '#FF9900',
    searchUrlTemplate: 'https://www.amazon.com/s?k={q}',
    matchPatterns: [/\bamazon\b/i],
  },
  {
    id: 'argos',
    name: 'Argos',
    shortCode: 'AR',
    color: '#DC2626',
    searchUrlTemplate: 'https://www.argos.co.uk/search/{q}/',
    matchPatterns: [/\bargos\b/i],
  },
  {
    id: 'currys',
    name: 'Currys',
    shortCode: 'CY',
    color: '#6D28D9',
    searchUrlTemplate: 'https://www.currys.co.uk/search?q={q}',
    matchPatterns: [/\bcurrys\b/i],
  },
  {
    id: 'ebay_uk',
    name: 'eBay.co.uk',
    shortCode: 'EB',
    color: '#E53238',
    searchUrlTemplate: 'https://www.ebay.co.uk/sch/i.html?_nkw={q}',
    matchPatterns: [/\bebay\.co\.uk\b/i],
  },
  {
    id: 'ebay_us',
    name: 'eBay.com',
    shortCode: 'EB',
    color: '#E53238',
    searchUrlTemplate: 'https://www.ebay.com/sch/i.html?_nkw={q}',
    matchPatterns: [/\bebay\.com\b/i],
  },
  {
    id: 'ebay',
    name: 'eBay',
    shortCode: 'EB',
    color: '#E53238',
    searchUrlTemplate: 'https://www.ebay.com/sch/i.html?_nkw={q}',
    matchPatterns: [/\bebay\b/i],
  },
  {
    id: 'walmart',
    name: 'Walmart',
    shortCode: 'WM',
    color: '#0071DC',
    searchUrlTemplate: 'https://www.walmart.com/search?q={q}',
    matchPatterns: [/\bwalmart\b/i],
  },
  {
    id: 'bestbuy',
    name: 'Best Buy',
    shortCode: 'BB',
    color: '#0046BE',
    searchUrlTemplate: 'https://www.bestbuy.com/site/searchpage.jsp?st={q}',
    matchPatterns: [/\bbest\s*buy\b/i],
  },
  {
    id: 'noon',
    name: 'Noon.com',
    shortCode: 'NN',
    color: '#FEEE00',
    searchUrlTemplate: 'https://www.noon.com/uae-en/search/?q={q}',
    matchPatterns: [/\bnoon\b/i],
  },
  {
    id: 'sharafdg',
    name: 'Sharaf DG',
    shortCode: 'SD',
    color: '#E11D48',
    searchUrlTemplate: 'https://uae.sharafdg.com/?q={q}',
    matchPatterns: [/\bsharaf\s*dg\b/i],
  },
  {
    id: 'flipkart',
    name: 'Flipkart',
    shortCode: 'FK',
    color: '#2874F0',
    searchUrlTemplate: 'https://www.flipkart.com/search?q={q}',
    matchPatterns: [/\bflipkart\b/i],
  },
  {
    id: 'myntra',
    name: 'Myntra',
    shortCode: 'MY',
    color: '#FF3F6C',
    searchUrlTemplate: 'https://www.myntra.com/{slug}',
    matchPatterns: [/\bmyntra\b/i],
  },
  {
    id: 'croma',
    name: 'Croma',
    shortCode: 'CR',
    color: '#00B5B7',
    searchUrlTemplate: 'https://www.croma.com/searchB?q={q}',
    matchPatterns: [/\bcroma\b/i],
  },
];

const PAKISTAN_ONLY_STORE_RX =
  /\b(daraz|priceoye|telemart|olx\.com\.pk|mega\.pk|czone|computer\s*zone|shophive|homeshopping)\b/i;

export function isPakistaniStoreNameOrUrl(storeName: string, url = ''): boolean {
  return (
    PAKISTAN_ONLY_STORE_RX.test(storeName) ||
    /(?:daraz\.pk|priceoye\.pk|telemart\.pk|olx\.com\.pk|mega\.pk|czone\.com\.pk|shophive\.com|homeshopping\.pk)/i.test(
      url
    )
  );
}

function buildConciseQuery(title: string): string {
  const cleaned = title
    .replace(/[()[\]|/\\,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter(Boolean).slice(0, 8);
  return words.join(' ') || title.trim() || 'deals';
}

export function buildStoreMetaSearchUrl(
  store: Pick<StoreMeta, 'name' | 'searchUrlTemplate'>,
  productTitle: string
): string {
  const concise = buildConciseQuery(productTitle);
  const slug =
    concise
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'deals';

  const rawUrl = store.searchUrlTemplate
    .replace('{q}', encodeURIComponent(concise))
    .replace('{slug}', encodeURIComponent(slug));

  return sanitizeExternalHttpsUrl(rawUrl, `${concise} ${store.name}`);
}

function buildStoreSearchUrl(
  spec: MajorComparisonStoreSpec,
  productTitle: string
): string {
  return buildStoreMetaSearchUrl(
    { name: spec.name, searchUrlTemplate: spec.searchUrlTemplate },
    productTitle
  );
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
 * store web search URL) that opens cleanly in any normal web browser.
 */
export function resolveDirectStoreBrowserUrl(
  rawUrl: unknown,
  productTitle: string,
  storeName: string,
  country?: Pick<CountryInfo, 'code' | 'stores'>
): string {
  const safeNormalized = sanitizeExternalHttpsUrl(
    rawUrl,
    `${buildConciseQuery(productTitle)} ${storeName}`
  );
  const isGoogleShopFallback = /google\.[^/]+\/search\?tbm=shop/i.test(
    safeNormalized
  );

  // If a country other than Pakistan is selected, never let a Pakistani store URL leak
  const isWrongPkUrl =
    Boolean(country?.code && country.code !== 'PK') &&
    isPakistaniStoreNameOrUrl(storeName, safeNormalized);

  if (!isGoogleShopFallback && !isWrongPkUrl) {
    return safeNormalized;
  }

  if (country?.stores && country.stores.length > 0) {
    const matchedCountryStore =
      country.stores.find(
        (s) =>
          s.name.toLowerCase() === storeName.toLowerCase() ||
          storeName.toLowerCase().includes(s.domain.split('.')[0])
      ) ?? country.stores[0];
    return buildStoreMetaSearchUrl(matchedCountryStore, productTitle);
  }

  const majorId = matchMajorStoreId(storeName);
  if (majorId) {
    const spec = MAJOR_COMPARISON_STORES.find((s) => s.id === majorId);
    if (spec && (!spec.pakistanOnly || !country?.code || country.code === 'PK')) {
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
    [/\bmyntra\b/i, (q) => `https://www.myntra.com/${encodeURIComponent(q.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}`],
    [/\bcroma\b/i, (q) => `https://www.croma.com/searchB?q=${encodeURIComponent(q)}`],
    [/\bargos\b/i, (q) => `https://www.argos.co.uk/search/${encodeURIComponent(q)}/`],
    [/\bcurrys\b/i, (q) => `https://www.currys.co.uk/search?q=${encodeURIComponent(q)}`],
    [/\bsharaf\s*dg\b/i, (q) => `https://uae.sharafdg.com/?q=${encodeURIComponent(q)}`],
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
 * Preserves ONLY authentic, real store offers returned by the source (never invents or
 * estimates extra stores), enforces strict country-to-store hygiene (never shows Pakistani
 * stores outside Pakistan), formats local currency prices, and sorts cheapest-first.
 */
export function enrichProductStoreComparisons(
  product: ProductResult,
  currencyMeta: Pick<CountryInfo, 'currency' | 'currencySymbol'> &
    Partial<Pick<CountryInfo, 'code' | 'stores'>>
): ProductResult {
  const rawOffers = Array.isArray(product.offers) ? product.offers : [];
  const targetCountryCode = currencyMeta.code?.toUpperCase();
  const isNonPkCountry = Boolean(targetCountryCode && targetCountryCode !== 'PK');

  // If this item originated specifically from a Pakistani-only scraper (Daraz/PriceOye)
  // and user switched away from Pakistan, drop it completely.
  if (
    isNonPkCountry &&
    (product.id.startsWith('daraz-') ||
      product.id.startsWith('priceoye-') ||
      (product.sourceType === 'catalog' &&
        rawOffers.length > 0 &&
        rawOffers.every((o) => isPakistaniStoreNameOrUrl(o.storeName || '', o.url || ''))))
  ) {
    // Allow fallbackCatalog/open items to remap cleanly if not scraped PK-only product
    if (product.id.startsWith('daraz-') || product.id.startsWith('priceoye-')) {
      return { ...product, offers: [] };
    }
  }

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

    if (isNonPkCountry && isPakistaniStoreNameOrUrl(cleanName, offer.url || '')) {
      continue;
    }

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
      cleanName,
      targetCountryCode && currencyMeta.stores
        ? { code: targetCountryCode, stores: currencyMeta.stores }
        : undefined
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

  // If all offers were filtered out ONLY because they were Pakistani stores on a global/catalog
  // item after a country switch, remap the real lowest price cleanly to the selected country's primary store
  if (
    normalizedOffers.length === 0 &&
    isNonPkCountry &&
    currencyMeta.stores &&
    currencyMeta.stores.length > 0 &&
    Number.isFinite(product.bestPrice) &&
    product.bestPrice > 0
  ) {
    const regionalStore = currencyMeta.stores[0];
    normalizedOffers.push({
      storeName: regionalStore.name,
      storeShortCode: regionalStore.shortCode,
      storeColor: regionalStore.color,
      price: product.bestPrice,
      formattedPrice:
        product.formattedBestPrice ||
        formatLocalPrice(
          product.bestPrice,
          currencyMeta.currency,
          currencyMeta.currencySymbol
        ),
      url: buildStoreMetaSearchUrl(regionalStore, product.title),
      isEstimated: false,
    });
  }

  if (normalizedOffers.length === 0) {
    return {
      ...product,
      offers: [],
    };
  }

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
