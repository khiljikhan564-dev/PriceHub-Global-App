import type { CategoryId, ProductResult } from '../types';

const TASTE_STORAGE_KEY = 'pricehub_user_taste_v1';

export type PriceTierPreference = 'budget' | 'mid' | 'premium';
type SpecificCategory = Exclude<CategoryId, 'all'>;

export interface UserTasteProfile {
  categoryScores: Record<SpecificCategory, number>;
  keywordWeights: Record<string, number>;
  budgetInteractions: number;
  midInteractions: number;
  premiumInteractions: number;
  skippedBudgetCount: number;
  recentPriceRatioEma: number;
  totalInteractions: number;
  priceTier: PriceTierPreference;
  updatedAt: number;
}

export interface ServerPreferenceHint {
  priceTier: PriceTierPreference;
  topCategories: SpecificCategory[];
  topKeywords: string[];
}

const DEFAULT_CATEGORY_SCORES: Record<SpecificCategory, number> = {
  electronics: 0,
  smartphones: 0,
  laptops: 0,
  fashion: 0,
  home: 0,
  watches: 0,
  sports: 0,
};

function createDefaultTaste(): UserTasteProfile {
  return {
    categoryScores: { ...DEFAULT_CATEGORY_SCORES },
    keywordWeights: {},
    budgetInteractions: 0,
    midInteractions: 0,
    premiumInteractions: 0,
    skippedBudgetCount: 0,
    recentPriceRatioEma: 0.65,
    totalInteractions: 0,
    priceTier: 'budget',
    updatedAt: Date.now(),
  };
}

export function loadTasteProfile(): UserTasteProfile {
  if (typeof window === 'undefined') return createDefaultTaste();
  try {
    const raw = window.localStorage.getItem(TASTE_STORAGE_KEY);
    if (!raw) return createDefaultTaste();
    const parsed = JSON.parse(raw) as Partial<UserTasteProfile>;
    return {
      categoryScores: {
        ...DEFAULT_CATEGORY_SCORES,
        ...(parsed.categoryScores ?? {}),
      },
      keywordWeights: parsed.keywordWeights ?? {},
      budgetInteractions: Number(parsed.budgetInteractions) || 0,
      midInteractions: Number(parsed.midInteractions) || 0,
      premiumInteractions: Number(parsed.premiumInteractions) || 0,
      skippedBudgetCount: Number(parsed.skippedBudgetCount) || 0,
      recentPriceRatioEma:
        typeof parsed.recentPriceRatioEma === 'number' &&
        Number.isFinite(parsed.recentPriceRatioEma)
          ? parsed.recentPriceRatioEma
          : 0.65,
      totalInteractions: Number(parsed.totalInteractions) || 0,
      priceTier:
        parsed.priceTier === 'premium' ||
        parsed.priceTier === 'mid' ||
        parsed.priceTier === 'budget'
          ? parsed.priceTier
          : 'budget',
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return createDefaultTaste();
  }
}

export function saveTasteProfile(profile: UserTasteProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Non-fatal if storage quota is full
  }
}

const CATEGORY_PATTERNS: Array<[SpecificCategory, RegExp]> = [
  [
    'smartphones',
    /\b(iphone|galaxy\s*s\d+|galaxy\s*a\d+|pixel|redmi|xiaomi|oneplus|oppo|vivo|realme|smartphone|phone|5g\s*mobile)\b/i,
  ],
  [
    'laptops',
    /\b(macbook|laptop|thinkpad|pavilion|xps|ideapad|vivobook|nitro|rog|ultrabook|chromebook|notebook|ryzen|core\s*i[3579])\b/i,
  ],
  [
    'watches',
    /\b(watch|smartwatch|g-shock|casio|seiko|garmin|tissot|rolex|omega|forerunner|chronograph|apple\s*watch)\b/i,
  ],
  [
    'electronics',
    /\b(headphone|earbuds|airpods|speaker|jbl|sony|bose|ipad|tablet|projector|charger|power\s*bank|camera|keyboard|mouse|monitor|tv)\b/i,
  ],
  [
    'fashion',
    /\b(sneaker|shoe|nike|adidas|puma|new\s*balance|jacket|hoodie|sunglasses|ray-ban|backpack|bag|shirt|denim|dress|handbag)\b/i,
  ],
  [
    'home',
    /\b(air\s*fryer|vacuum|nespresso|coffee|blender|kitchenaid|ninja|purifier|philips|dyson|espresso|kettle|toaster|led|lamp)\b/i,
  ],
  [
    'sports',
    /\b(running|gym|dumbbell|football|soccer|yonex|badminton|tennis|yoga|fitness|treadmill|bicycle|workout)\b/i,
  ],
];

const STOP_KEYWORDS = new Set([
  'with',
  'for',
  'and',
  'the',
  'new',
  'best',
  'sale',
  'deal',
  'deals',
  'price',
  'online',
  'buy',
  'shop',
  'pro',
  'max',
  'plus',
  'ultra',
  'mini',
  'black',
  'white',
  'blue',
  'silver',
  'gold',
]);

export function inferCategoriesFromText(text: string): SpecificCategory[] {
  const matched: SpecificCategory[] = [];
  for (const [cat, regex] of CATEGORY_PATTERNS) {
    if (regex.test(text)) {
      matched.push(cat);
    }
  }
  return matched;
}

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_KEYWORDS.has(w))
    .slice(0, 5);
}

function pruneKeywords(weights: Record<string, number>): Record<string, number> {
  const entries = Object.entries(weights)
    .filter(([, score]) => score > 0.25)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24);
  return Object.fromEntries(entries);
}

function computePriceTier(taste: UserTasteProfile): PriceTierPreference {
  if (
    taste.skippedBudgetCount >= 2 ||
    taste.recentPriceRatioEma >= 1.15 ||
    (taste.premiumInteractions >= 2 &&
      taste.premiumInteractions >= taste.budgetInteractions)
  ) {
    return 'premium';
  }
  if (
    taste.recentPriceRatioEma >= 0.88 ||
    (taste.midInteractions >= 2 && taste.budgetInteractions <= 1)
  ) {
    return 'mid';
  }
  return 'budget';
}

export function recordCategorySignal(
  current: UserTasteProfile,
  category: CategoryId
): UserTasteProfile {
  if (category === 'all') return current;
  const next: UserTasteProfile = {
    ...current,
    categoryScores: {
      ...current.categoryScores,
      [category]: (current.categoryScores[category] || 0) + 2.5,
    },
    totalInteractions: current.totalInteractions + 1,
    updatedAt: Date.now(),
  };
  saveTasteProfile(next);
  return next;
}

export function recordSearchSignal(
  current: UserTasteProfile,
  query: string,
  activeCategory: CategoryId
): UserTasteProfile {
  const inferred = inferCategoriesFromText(query);
  if (activeCategory !== 'all' && !inferred.includes(activeCategory)) {
    inferred.push(activeCategory);
  }

  const nextScores = { ...current.categoryScores };
  for (const cat of inferred) {
    nextScores[cat] = (nextScores[cat] || 0) + 2.0;
  }

  const nextKeywords = { ...current.keywordWeights };
  for (const kw of extractKeywords(query)) {
    nextKeywords[kw] = (nextKeywords[kw] || 0) + 2.2;
  }

  // Detect premium intent words in search
  let nextEma = current.recentPriceRatioEma;
  let nextPremium = current.premiumInteractions;
  if (/\b(pro\s*max|ultra|flagship|luxury|macbook\s*pro|oled|titanium|rolex|dyson)\b/i.test(query)) {
    nextPremium += 1;
    nextEma = nextEma * 0.65 + 1.45 * 0.35;
  } else if (/\b(budget|cheap|affordable|under|discount|flash\s*sale)\b/i.test(query)) {
    nextEma = nextEma * 0.65 + 0.55 * 0.35;
  }

  const next: UserTasteProfile = {
    ...current,
    categoryScores: nextScores,
    keywordWeights: pruneKeywords(nextKeywords),
    premiumInteractions: nextPremium,
    recentPriceRatioEma: nextEma,
    totalInteractions: current.totalInteractions + 1,
    updatedAt: Date.now(),
    priceTier: 'budget',
  };
  next.priceTier = computePriceTier(next);
  saveTasteProfile(next);
  return next;
}

export function recordProductInteractionSignal(
  current: UserTasteProfile,
  product: ProductResult,
  feedProducts: ProductResult[],
  weight = 1.5
): UserTasteProfile {
  const inferred = inferCategoriesFromText(product.title);
  const nextScores = { ...current.categoryScores };
  for (const cat of inferred) {
    nextScores[cat] = (nextScores[cat] || 0) + weight * 1.4;
  }

  const nextKeywords = { ...current.keywordWeights };
  for (const kw of extractKeywords(product.title)) {
    nextKeywords[kw] = (nextKeywords[kw] || 0) + weight * 0.9;
  }

  const validPrices = feedProducts
    .map((p) => p.bestPrice)
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  const median =
    validPrices.length > 0
      ? validPrices[Math.floor(validPrices.length / 2)]
      : product.bestPrice;
  const p33 =
    validPrices.length > 0
      ? validPrices[Math.floor(validPrices.length * 0.33)]
      : median * 0.75;
  const p66 =
    validPrices.length > 0
      ? validPrices[Math.floor(validPrices.length * 0.66)]
      : median * 1.25;

  const priceRatio =
    median > 0 ? Math.min(3.5, Math.max(0.2, product.bestPrice / median)) : 1;

  let budgetInc = 0;
  let midInc = 0;
  let premiumInc = 0;
  let skippedInc = 0;

  if (product.bestPrice >= Math.max(p66, median * 1.18)) {
    premiumInc = 1;
    // Check if user scrolled past cheaper/budget products earlier in the feed to pick this higher-end product
    const clickedIdx = feedProducts.findIndex((p) => p.id === product.id);
    if (clickedIdx >= 1) {
      const skippedBudgetItems = feedProducts
        .slice(0, clickedIdx)
        .filter((p) => p.bestPrice > 0 && p.bestPrice <= Math.max(p33, product.bestPrice * 0.65));
      if (skippedBudgetItems.length >= 1) {
        skippedInc = 1;
      }
    }
  } else if (product.bestPrice <= Math.min(p33, median * 0.82)) {
    budgetInc = 1;
  } else {
    midInc = 1;
  }

  const alpha = weight >= 2.5 ? 0.45 : 0.32;
  const nextEma =
    current.recentPriceRatioEma * (1 - alpha) + priceRatio * alpha;

  const next: UserTasteProfile = {
    ...current,
    categoryScores: nextScores,
    keywordWeights: pruneKeywords(nextKeywords),
    budgetInteractions: current.budgetInteractions + budgetInc,
    midInteractions: current.midInteractions + midInc,
    premiumInteractions: current.premiumInteractions + premiumInc,
    skippedBudgetCount: current.skippedBudgetCount + skippedInc,
    recentPriceRatioEma: nextEma,
    totalInteractions: current.totalInteractions + 1,
    updatedAt: Date.now(),
    priceTier: 'budget',
  };
  next.priceTier = computePriceTier(next);
  saveTasteProfile(next);
  return next;
}

export function buildServerPreferenceHint(
  taste: UserTasteProfile
): ServerPreferenceHint {
  const topCategories = (
    Object.entries(taste.categoryScores) as Array<[SpecificCategory, number]>
  )
    .filter(([, score]) => score >= 1.5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat]) => cat);

  const topKeywords = Object.entries(taste.keywordWeights)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([kw]) => kw);

  return {
    priceTier: taste.priceTier,
    topCategories,
    topKeywords,
  };
}

export function rankSmartFeed(
  products: ProductResult[],
  taste: UserTasteProfile,
  options?: { isDefaultHome?: boolean }
): ProductResult[] {
  // Always strictly deduplicate by ID and require at least 1 verified real store
  const seenIds = new Set<string>();
  const unique: ProductResult[] = [];
  for (const p of products) {
    if (!p.id || seenIds.has(p.id)) continue;
    if (!Array.isArray(p.offers) || p.offers.length < 1) continue;
    seenIds.add(p.id);
    unique.push(p);
  }
  if (unique.length <= 1) return unique;

  const validPrices = unique
    .map((p) => p.bestPrice)
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);
  const medianPrice =
    validPrices.length > 0
      ? validPrices[Math.floor(validPrices.length / 2)]
      : 100;

  const maxCatScore = Math.max(
    1,
    ...Object.values(taste.categoryScores)
  );

  const scored = unique.map((product, originalIdx) => {
    let score = 0;

    // -1. Freshness priority: newly uploaded products (minutes/hours) rank at the top,
    // followed seamlessly by recent 2-3 day popular items and full catalog fill
    if (product.freshnessTier === 'new_minutes' || product.isNewListing) {
      score += product.freshnessTier === 'new_minutes' ? 68 : 48;
    } else if (product.freshnessTier === 'new_hours') {
      score += 48;
    } else if (product.freshnessTier === 'recent_days') {
      score += 20;
    }

    // 0. Multi-Store Comparison Bonus (2+ verified stores rank strongly above 1 verified store)
    score +=
      product.offers.length >= 2
        ? 80 + Math.min(18, (product.offers.length - 1) * 6)
        : 32;

    // 1. Trending, Flash Sales & Discount Value Score (0..48 pts)
    const offerPrices = product.offers.map((o) => o.price).filter((p) => p > 0);
    const maxOffer = offerPrices.length > 0 ? Math.max(...offerPrices) : product.bestPrice;
    const spreadRatio =
      maxOffer > product.bestPrice && maxOffer > 0
        ? (maxOffer - product.bestPrice) / maxOffer
        : 0;
    score += Math.min(12, spreadRatio * 120);

    if (typeof product.discountPercent === 'number' && product.discountPercent > 0) {
      score += Math.min(28, product.discountPercent * 0.55);
    }
    if (product.isFlashSale) {
      score += options?.isDefaultHome ? 22 : 10;
    }

    const ratingBoost = Math.max(0, (product.rating - 3.5) * 4);
    const velocityBoost = Math.min(
      8,
      Math.log10(Math.max(1, product.reviewCount) + 1) * 2.4
    );
    score += ratingBoost + velocityBoost;

    if (/\b(sale|deal|discount|new|2025|2026|pro|edition|bundle)\b/i.test(product.title)) {
      score += 5;
    }

    // 2. Adaptive Price Tier Score (0..44 pts)
    const ratio =
      medianPrice > 0 && product.bestPrice > 0
        ? product.bestPrice / medianPrice
        : 1;

    if (taste.priceTier === 'premium' && !options?.isDefaultHome) {
      // User skipped budget items or clicked higher-end products -> boost premium/expensive products
      if (ratio >= 1.25) {
        score += 36 + Math.min(8, (ratio - 1.25) * 6);
      } else if (ratio >= 0.95) {
        score += 22;
      } else if (ratio >= 0.65) {
        score += 9;
      } else {
        score += 1;
      }
    } else if (taste.priceTier === 'mid' && !options?.isDefaultHome) {
      const dist = Math.abs(ratio - 1.05);
      score += Math.max(4, 34 - dist * 20);
    } else {
      // Default on Home/Start screen: prioritize cheapest & highest-discount deals first
      if (ratio <= 0.55) {
        score += 44;
      } else if (ratio <= 0.78) {
        score += 36;
      } else if (ratio <= 1.05) {
        score += 24;
      } else if (ratio <= 1.45) {
        score += 12;
      } else {
        score += 2;
      }
    }

    // 3. Browsing Interest & Category Affinity Score (0..32 pts)
    if (taste.totalInteractions > 0) {
      const productCats = inferCategoriesFromText(product.title);
      let bestCatAffinity = 0;
      for (const cat of productCats) {
        const normalized = (taste.categoryScores[cat] || 0) / maxCatScore;
        if (normalized > bestCatAffinity) {
          bestCatAffinity = normalized;
        }
      }
      score += bestCatAffinity * 22;

      const lowerTitle = product.title.toLowerCase();
      let kwBoost = 0;
      for (const [kw, kwWeight] of Object.entries(taste.keywordWeights)) {
        if (lowerTitle.includes(kw)) {
          kwBoost += Math.min(5, kwWeight);
        }
      }
      score += Math.min(12, kwBoost);
    }

    // Preserve light organic freshness tie-breaker
    if (options?.isDefaultHome) {
      score += Math.max(0, 3 - originalIdx * 0.08);
    }

    return { product, score, originalIdx };
  });

  scored.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.05) {
      return b.score - a.score;
    }
    return a.originalIdx - b.originalIdx;
  });

  return scored.map((entry) => entry.product);
}
