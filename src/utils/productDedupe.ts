import type { ProductResult } from '../types';

const FILLER_TOKENS = new Set([
  'a',
  'an',
  'and',
  'the',
  'for',
  'with',
  'of',
  'in',
  'on',
  'to',
  'by',
  'from',
  'new',
  'brand',
  'boxed',
  'sealed',
  'factory',
  'unlocked',
  'official',
  'original',
  'authentic',
  'genuine',
  'warranty',
  'free',
  'shipping',
  'delivery',
  'express',
  'fast',
  'edition',
  'global',
  'version',
  'international',
  'carrier',
  'sale',
  'deal',
  'deals',
  'flash',
  'hot',
  'best',
  'top',
  'cheap',
  'price',
  'buy',
  'online',
  'store',
  'shop',
  'pakistan',
  'pk',
  'usa',
  'uk',
  'uae',
  'black',
  'white',
  'silver',
  'gold',
  'blue',
  'green',
  'gray',
  'grey',
  'titanium',
  'natural',
  'midnight',
  'starlight',
  'pink',
  'purple',
  'red',
  'yellow',
  'orange',
  'obsidian',
  'hazel',
  'porcelain',
  'graphite',
  'phantom',
  'cream',
  'violet',
]);

function normalizeToken(raw: string): string {
  let tok = raw.toLowerCase().trim();
  if (tok.length > 4 && tok.endsWith('s') && !tok.endsWith('ss')) {
    tok = tok.slice(0, -1);
  }
  return tok;
}

export function extractCanonicalTokens(title: string): string[] {
  const cleaned = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map(normalizeToken)
    .filter((tok) => tok.length >= 2 && !FILLER_TOKENS.has(tok));

  // Preserve order while deduplicating repeated tokens in the same title
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const tok of cleaned) {
    if (seen.has(tok)) continue;
    seen.add(tok);
    unique.push(tok);
  }
  return unique;
}

export function canonicalProductTitleKey(title: string): string {
  const tokens = extractCanonicalTokens(title);
  if (tokens.length > 0) {
    return tokens.slice(0, 7).join('-');
  }
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 48);
}

export function normalizeUrlKey(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    // Strip tracking params while keeping product path/query identity
    const cleanParams = new URLSearchParams();
    parsed.searchParams.forEach((v, k) => {
      if (!/^(utm_|ref|fbclid|gclid|src|spm|aff)/i.test(k)) {
        cleanParams.set(k, v);
      }
    });
    const qs = cleanParams.toString();
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}${qs ? `?${qs}` : ''}`;
  } catch {
    return trimmed;
  }
}

export function getProductDedupeKeys(product: ProductResult): string[] {
  const keys: string[] = [];
  const id = (product.id || '').trim().toLowerCase();
  if (id) {
    keys.push(`id:${id}`);
  }
  const canon = canonicalProductTitleKey(product.title);
  if (canon) {
    keys.push(`canon:${canon}`);
  }
  const sortedCanon = extractCanonicalTokens(product.title)
    .slice(0, 6)
    .sort()
    .join('-');
  if (sortedCanon) {
    keys.push(`sorted:${sortedCanon}`);
  }
  const rawImg = (product.imageUrl || '').trim();
  const isLocalCatalogAsset =
    rawImg.startsWith('/src/assets/') || rawImg.startsWith('/assets/');
  if (!isLocalCatalogAsset) {
    const imgKey = normalizeUrlKey(rawImg);
    if (imgKey) {
      keys.push(`img:${imgKey}`);
    }
  }
  const primaryOfferUrl = normalizeUrlKey(product.offers?.[0]?.url);
  if (primaryOfferUrl && !primaryOfferUrl.includes('google.com/search')) {
    keys.push(`url:${primaryOfferUrl}`);
  }
  return keys;
}

export function areProductsNearDuplicates(
  aTitle: string,
  bTitle: string
): boolean {
  const tokA = extractCanonicalTokens(aTitle);
  const tokB = extractCanonicalTokens(bTitle);
  if (tokA.length === 0 || tokB.length === 0) return false;

  const setA = new Set(tokA.slice(0, 7));
  const setB = new Set(tokB.slice(0, 7));

  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  const jaccard = union === 0 ? 0 : intersection / union;

  if (jaccard >= 0.82) return true;

  // Check if numeric/model tokens conflict (e.g., iPhone 14 vs iPhone 15, 128GB vs 256GB)
  const numsA = tokA.filter((t) => /\d/.test(t));
  const numsB = tokB.filter((t) => /\d/.test(t));
  if (numsA.length > 0 && numsB.length > 0) {
    const numSetB = new Set(numsB);
    const sameNums = numsA.every((n) => numSetB.has(n));
    if (!sameNums) return false;
  }

  const minLen = Math.min(setA.size, setB.size);
  return minLen >= 3 && intersection >= minLen && jaccard >= 0.72;
}

export function dedupeProductsWithKeys(
  items: ProductResult[],
  existingSeenKeys?: Set<string>,
  existingTitles?: string[]
): { unique: ProductResult[]; seenKeys: Set<string> } {
  const seenKeys = existingSeenKeys ? new Set(existingSeenKeys) : new Set<string>();
  const acceptedTitles = existingTitles ? [...existingTitles] : [];
  const unique: ProductResult[] = [];

  for (const item of items) {
    if (!item || typeof item.title !== 'string' || !item.title.trim()) continue;
    const keys = getProductDedupeKeys(item);
    if (keys.some((k) => seenKeys.has(k))) {
      continue;
    }
    const isNearDup = acceptedTitles.some((t) =>
      areProductsNearDuplicates(t, item.title)
    );
    if (isNearDup) {
      continue;
    }
    for (const k of keys) {
      seenKeys.add(k);
    }
    acceptedTitles.push(item.title);
    unique.push(item);
  }

  return { unique, seenKeys };
}

export function dedupeProductList(
  items: ProductResult[],
  existingSeenKeys?: Set<string>,
  existingTitles?: string[]
): ProductResult[] {
  return dedupeProductsWithKeys(items, existingSeenKeys, existingTitles).unique;
}
