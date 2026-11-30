import type { ProductResult } from '../types';
import { canonicalProductTitleKey } from './productDedupe';
import {
  decodeTamperProtectedJson,
  encodeTamperProtectedJson,
  sanitizePlainText,
} from './security';

export interface ProductUserReview {
  id: string;
  productKey: string;
  author: string;
  rating: number; // 1..5
  title: string;
  comment: string;
  createdAt: string;
}

export interface AppUserReview {
  id: string;
  author: string;
  rating: number; // 1..5
  comment: string;
  createdAt: string;
}

export interface AppReviewsStorageState {
  reviews: AppUserReview[];
  hasSubmitted: boolean;
  promptDismissedAt?: string;
  installedAt?: string;
}

const PRODUCT_REVIEWS_KEY = 'pricehub_product_reviews_v1';
const APP_REVIEWS_KEY = 'pricehub_app_reviews_v1';

const DEFAULT_APP_REVIEWS: AppUserReview[] = [
  {
    id: 'app-seed-1',
    author: 'Usman A.',
    rating: 5,
    comment: 'Super fast price comparison between Daraz, PriceOye, and Amazon in PKR!',
    createdAt: '2026-10-18T10:00:00.000Z',
  },
  {
    id: 'app-seed-2',
    author: 'Fatima K.',
    rating: 5,
    comment: 'Clean layout and the multi-store breakdown saved me Rs. 3,500 on earbuds.',
    createdAt: '2026-10-29T14:20:00.000Z',
  },
];

function isValidProductReviewMap(
  candidate: unknown
): candidate is Record<string, ProductUserReview[]> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  for (const list of Object.values(candidate as Record<string, unknown>)) {
    if (!Array.isArray(list)) return false;
    for (const r of list) {
      if (!r || typeof r !== 'object') return false;
      const rev = r as Partial<ProductUserReview>;
      if (
        typeof rev.id !== 'string' ||
        typeof rev.author !== 'string' ||
        typeof rev.rating !== 'number' ||
        typeof rev.comment !== 'string'
      ) {
        return false;
      }
    }
  }
  return true;
}

function readProductReviewsMap(): Record<string, ProductUserReview[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PRODUCT_REVIEWS_KEY);
    if (!raw) return {};
    const decoded = decodeTamperProtectedJson(
      PRODUCT_REVIEWS_KEY,
      raw,
      isValidProductReviewMap,
      true
    );
    return decoded?.data ?? {};
  } catch {
    return {};
  }
}

function writeProductReviewsMap(
  map: Record<string, ProductUserReview[]>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PRODUCT_REVIEWS_KEY,
      encodeTamperProtectedJson(PRODUCT_REVIEWS_KEY, map)
    );
  } catch {
    // Ignore storage errors
  }
}

export function getProductReviewKey(product: Pick<ProductResult, 'id' | 'title'>): string {
  const canon = canonicalProductTitleKey(product.title);
  return canon || product.id;
}

export function getProductReviews(
  product: Pick<ProductResult, 'id' | 'title'>
): ProductUserReview[] {
  const key = getProductReviewKey(product);
  const map = readProductReviewsMap();
  return Array.isArray(map[key]) ? map[key] : [];
}

export function addProductReview(params: {
  product: Pick<ProductResult, 'id' | 'title'>;
  author: string;
  rating: number;
  title: string;
  comment: string;
}): ProductUserReview[] {
  const key = getProductReviewKey(params.product);
  const map = readProductReviewsMap();
  const existing = Array.isArray(map[key]) ? map[key] : [];

  const clampedRating = Math.min(5, Math.max(1, Math.round(params.rating)));
  const cleanAuthor = sanitizePlainText(params.author, 50) || 'Verified Shopper';
  const cleanTitle = sanitizePlainText(params.title, 100);
  const cleanComment = sanitizePlainText(params.comment, 500);

  if (!cleanComment) {
    return existing;
  }

  const nextReview: ProductUserReview = {
    id: `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    productKey: key,
    author: cleanAuthor,
    rating: clampedRating,
    title: cleanTitle || `${clampedRating}-Star Review`,
    comment: cleanComment,
    createdAt: new Date().toISOString(),
  };

  const nextList = [nextReview, ...existing].slice(0, 50);
  map[key] = nextList;
  writeProductReviewsMap(map);
  return nextList;
}

export function getMergedProductRating(
  product: Pick<ProductResult, 'id' | 'title' | 'rating' | 'reviewCount'>,
  userReviewsOverride?: ProductUserReview[]
): { averageRating: number; totalCount: number; userCount: number } {
  const userReviews = userReviewsOverride ?? getProductReviews(product);
  const baseCount = Math.max(0, product.reviewCount || 0);
  const baseRating = Math.min(5, Math.max(1, product.rating || 4.5));

  if (userReviews.length === 0) {
    return {
      averageRating: Math.round(baseRating * 10) / 10,
      totalCount: baseCount,
      userCount: 0,
    };
  }

  const userSum = userReviews.reduce((acc, r) => acc + r.rating, 0);
  const effectiveBaseWeight = baseCount > 0 ? Math.min(baseCount, 25) : 0;
  const weightedTotal = baseRating * effectiveBaseWeight + userSum;
  const weightedDenom = effectiveBaseWeight + userReviews.length;

  return {
    averageRating: Math.round((weightedTotal / Math.max(1, weightedDenom)) * 10) / 10,
    totalCount: baseCount + userReviews.length,
    userCount: userReviews.length,
  };
}

function isValidAppReviewsState(
  candidate: unknown
): candidate is AppReviewsStorageState {
  if (!candidate || typeof candidate !== 'object') return false;
  const s = candidate as Partial<AppReviewsStorageState>;
  return Array.isArray(s.reviews) && typeof s.hasSubmitted === 'boolean';
}

export function getAppReviewsState(): AppReviewsStorageState {
  if (typeof window === 'undefined') {
    return { reviews: DEFAULT_APP_REVIEWS, hasSubmitted: false };
  }
  try {
    const raw = window.localStorage.getItem(APP_REVIEWS_KEY);
    if (!raw) {
      return { reviews: DEFAULT_APP_REVIEWS, hasSubmitted: false };
    }
    const decoded = decodeTamperProtectedJson(
      APP_REVIEWS_KEY,
      raw,
      isValidAppReviewsState,
      true
    );
    if (!decoded) {
      return { reviews: DEFAULT_APP_REVIEWS, hasSubmitted: false };
    }
    return {
      ...decoded.data,
      reviews:
        decoded.data.reviews.length > 0
          ? decoded.data.reviews
          : DEFAULT_APP_REVIEWS,
    };
  } catch {
    return { reviews: DEFAULT_APP_REVIEWS, hasSubmitted: false };
  }
}

function saveAppReviewsState(state: AppReviewsStorageState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      APP_REVIEWS_KEY,
      encodeTamperProtectedJson(APP_REVIEWS_KEY, state)
    );
  } catch {
    // Ignore storage errors
  }
}

export function submitAppReview(params: {
  author: string;
  rating: number;
  comment: string;
}): AppReviewsStorageState {
  const current = getAppReviewsState();
  const clampedRating = Math.min(5, Math.max(1, Math.round(params.rating)));
  const cleanAuthor = sanitizePlainText(params.author, 50) || 'App User';
  const cleanComment = sanitizePlainText(params.comment, 400);
  if (!cleanComment) return current;

  const entry: AppUserReview = {
    id: `app-${Date.now().toString(36)}`,
    author: cleanAuthor,
    rating: clampedRating,
    comment: cleanComment,
    createdAt: new Date().toISOString(),
  };

  const nextState: AppReviewsStorageState = {
    ...current,
    hasSubmitted: true,
    reviews: [entry, ...current.reviews].slice(0, 30),
  };
  saveAppReviewsState(nextState);
  return nextState;
}

export function dismissAppReviewPrompt(): AppReviewsStorageState {
  const current = getAppReviewsState();
  const nextState: AppReviewsStorageState = {
    ...current,
    promptDismissedAt: new Date().toISOString(),
  };
  saveAppReviewsState(nextState);
  return nextState;
}

export function markAppInstalledForReview(): AppReviewsStorageState {
  const current = getAppReviewsState();
  const nextState: AppReviewsStorageState = {
    ...current,
    installedAt: current.installedAt || new Date().toISOString(),
  };
  saveAppReviewsState(nextState);
  return nextState;
}

export function computeAverageAppRating(reviews: AppUserReview[]): number {
  if (!reviews.length) return 4.9;
  const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  return Math.round(avg * 10) / 10;
}
