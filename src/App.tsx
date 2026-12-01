import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Loader2,
  RefreshCw,
  SearchX,
} from 'lucide-react';
import {
  CartView,
  OrdersView,
  SavedView,
  SettingsView,
} from './components/AlibabaTabViews';
import { AppReviewModal } from './components/AppReviewModal';
import { AuthGate, type AuthSession } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { CheckoutModal } from './components/CheckoutModal';
import { Footer } from './components/Footer';
import { HeroSection, type QuickServiceId } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductSkeleton } from './components/ProductSkeleton';
import { RewardsGiveawayView } from './components/RewardsGiveawayView';
import { COUNTRIES, getCountryByCode } from './data/countries';
import { getFallbackCatalogProducts } from './data/fallbackCatalog';
import { LANGUAGES, TRANSLATIONS } from './data/translations';
import { fetchDirectClientShopping } from './utils/clientShoppingApi';
import { detectBrowserLocation, getDialCodeForCountry } from './utils/geoDetect';
import { scoreRelatedSearchMatch } from './utils/strictSearchMatch';
import {
  buildFeedCacheKey,
  clearFeedCache,
  readCachedFeed,
  readCachedFeedAsync,
  useSlowConnection,
  writeCachedFeed,
} from './utils/networkAndCache';
import {
  getTavilyDailyQuotaStatus,
  read7DaySearchCache,
  recordTavilyDailyCall,
  write7DaySearchCache,
} from './utils/tavilyQuotaAndCache';
import {
  buildServerPreferenceHint,
  loadTasteProfile,
  rankSmartFeed,
  recordCategorySignal,
  recordProductInteractionSignal,
  recordSearchSignal,
  type UserTasteProfile,
} from './utils/smartFeedAlgorithm';
import {
  ClientRateLimiter,
  decodeTamperProtectedJson,
  encodeTamperProtectedJson,
  isValidStoredSession,
  readSafeUrlQueryParam,
  sanitizeSearchQuery,
  sanitizeStoredSession,
  sha256HashPassword,
} from './utils/security';
import {
  isLocalFallbackToken,
  localChangePassword,
  localGetAccountState,
  localSyncAccountData,
  localUpdateProfile,
  tryFetchJson,
} from './utils/localAuthFallback';
import {
  canonicalProductTitleKey,
  dedupeProductsWithKeys,
  getProductDedupeKeys,
} from './utils/productDedupe';
import { enrichProductStoreComparisons } from './utils/storeComparisons';
import {
  computeAverageAppRating,
  dismissAppReviewPrompt,
  getAppReviewsState,
  markAppInstalledForReview,
  type AppReviewsStorageState,
} from './utils/reviewsStore';
import type {
  AlertPreferences,
  AppTab,
  CartItem,
  CategoryId,
  CountryInfo,
  LanguageCode,
  OrderRecord,
  ProductResult,
  SearchResponse,
  SecurityPreferences,
  SortOption,
  UserProfile,
} from './types';

const PULL_TRIGGER_PX = 56;
const SESSION_STORAGE_KEY = 'pricehub_user_session';
const PENDING_REFERRAL_STORAGE_KEY = 'pricehub_pending_referral_v1';

function readStoredUserSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const decoded = decodeTamperProtectedJson(
      SESSION_STORAGE_KEY,
      raw,
      isValidStoredSession,
      true
    );
    if (!decoded) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    const sanitized = sanitizeStoredSession(decoded.data);
    if (decoded.needsRewrap) {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        encodeTamperProtectedJson(SESSION_STORAGE_KEY, sanitized)
      );
    }
    return sanitized;
  } catch {
    return null;
  }
}

function writeStoredUserSession(next: AuthSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (next) {
      const sanitized = sanitizeStoredSession(next);
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        encodeTamperProtectedJson(SESSION_STORAGE_KEY, sanitized)
      );
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const initialLocation = useMemo(() => detectBrowserLocation(), []);

  const initialStoredSession = useMemo(() => readStoredUserSession(), []);

  const initialUrlQuery = useMemo(() => readSafeUrlQueryParam('q'), []);

  const initialCountryInfo = useMemo(() => {
    const baseCountry = getCountryByCode(initialLocation.countryCode);
    let hasCustomCurrency = false;
    try {
      hasCustomCurrency =
        window.localStorage.getItem('pricehub_custom_currency_v1') === '1';
    } catch {
      hasCustomCurrency = false;
    }
    const desiredCurrency = (initialStoredSession?.profile?.defaultCurrency || '')
      .trim()
      .toUpperCase();
    if (
      !hasCustomCurrency ||
      !desiredCurrency ||
      desiredCurrency === baseCountry.currency
    ) {
      return baseCountry;
    }
    const matched = COUNTRIES.find((c) => c.currency === desiredCurrency);
    return matched
      ? {
          ...baseCountry,
          currency: matched.currency,
          currencySymbol: matched.currencySymbol,
          rateFromUSD: matched.rateFromUSD,
        }
      : baseCountry;
  }, [initialLocation.countryCode, initialStoredSession]);

  const initialCacheSnapshot = useMemo(() => {
    if (!initialStoredSession) return null;
    const key = buildFeedCacheKey({
      countryCode: initialLocation.countryCode,
      currency: initialCountryInfo.currency,
      language: 'en',
      category: 'all',
      query: initialUrlQuery,
    });
    const snap = readCachedFeed(key);
    if (!snap) return null;
    const enriched = dedupeProductsWithKeys(
      snap.products
        .map((p) => enrichProductStoreComparisons(p, initialCountryInfo))
        .filter((p) => Array.isArray(p.offers) && p.offers.length >= 1)
    ).unique;
    return enriched.length > 0 ? { ...snap, products: enriched } : null;
  }, [
    initialLocation.countryCode,
    initialCountryInfo,
    initialStoredSession,
    initialUrlQuery,
  ]);

  const initialSeedFeed = useMemo(
    () =>
      getFallbackCatalogProducts({
        country: initialCountryInfo,
        category: 'all',
        query: initialUrlQuery,
        page: 1,
        pageSize: 18,
      }),
    [initialCountryInfo, initialUrlQuery]
  );

  const [session, setSession] = useState<AuthSession | null>(initialStoredSession);
  const [authChecking, setAuthChecking] = useState<boolean>(!initialStoredSession);

  const [countryCode, setCountryCode] = useState<string>(
    initialLocation.countryCode
  );
  const [language, setLanguage] = useState<LanguageCode>('en');
  const userOverrodeGeoRef = useRef<boolean>(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('pricehub_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return false;
  });

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [inputQuery, setInputQuery] = useState<string>(initialUrlQuery);
  const [activeSearchQuery, setActiveSearchQuery] =
    useState<string>(initialUrlQuery);
  const [activeCategory, setActiveCategory] = useState<CategoryId>('all');
  const [activeService, setActiveService] = useState<QuickServiceId | null>(
    null
  );
  const [sortBy, setSortBy] = useState<SortOption | null>(null);

  const [products, setProducts] = useState<ProductResult[]>(() => {
    const cachedList = (initialCacheSnapshot?.products ?? []).filter(
      (p) => Array.isArray(p.offers) && p.offers.length >= 1
    );
    if (cachedList.length > 0) return cachedList;
    return initialSeedFeed.products;
  });
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(
    () => initialCacheSnapshot?.hasMore ?? true
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<ProductResult[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const baseCountry = getCountryByCode(initialLocation.countryCode);
    return (
      initialStoredSession?.profile ?? {
        fullName: '',
        email: initialStoredSession?.email ?? '',
        phoneCountryCode: getDialCodeForCountry(initialLocation.countryCode),
        phoneNumber: '',
        deliveryAddress: '',
        defaultCurrency: baseCountry.currency,
      }
    );
  });
  const [alertPreferences, setAlertPreferences] = useState<AlertPreferences>(
    () =>
      initialStoredSession?.alerts ?? {
        priceDropAlerts: true,
        globalDealNotifications: true,
        accountActivityAlerts: true,
      }
  );
  const [securityPreferences, setSecurityPreferences] =
    useState<SecurityPreferences>(
      () =>
        initialStoredSession?.security ?? {
          twoFactorEnabled: false,
        }
    );

  const [detailProduct, setDetailProduct] = useState<ProductResult | null>(
    null
  );
  const [checkoutState, setCheckoutState] = useState<{
    product: ProductResult | null;
    storeIndex: number;
    quantity: number;
    isCart: boolean;
  } | null>(null);

  const [reviewVersion, setReviewVersion] = useState<number>(0);
  const [appReviewsState, setAppReviewsState] = useState<AppReviewsStorageState>(
    () => getAppReviewsState()
  );
  const [appReviewOpen, setAppReviewOpen] = useState<boolean>(false);
  const [appReviewTrigger, setAppReviewTrigger] = useState<
    'installed' | 'dwell' | 'manual'
  >('manual');

  const isLiteMode = useSlowConnection();
  const [tasteProfile, setTasteProfile] = useState<UserTasteProfile>(() =>
    loadTasteProfile()
  );
  const tasteProfileRef = useRef<UserTasteProfile>(tasteProfile);
  tasteProfileRef.current = tasteProfile;

  const [pullDistance, setPullDistance] = useState<number>(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState<boolean>(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const appendAbortControllerRef = useRef<AbortController | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const isFetchingMoreRef = useRef<boolean>(false);
  const consecutiveEmptyAppendRef = useRef<number>(0);
  const seenProductKeysRef = useRef<Set<string>>(new Set());
  const requestGenRef = useRef<number>(0);
  const inFlightInitialSigRef = useRef<string | null>(null);
  const productsRef = useRef<ProductResult[]>(products);
  productsRef.current = products;
  const searchRateLimiterRef = useRef(new ClientRateLimiter(15, 60_000));
  const refreshRateLimiterRef = useRef(new ClientRateLimiter(10, 60_000));
  const pullDistanceRef = useRef<number>(0);
  const isPullRefreshingRef = useRef<boolean>(false);
  const touchStartYRef = useRef<number | null>(null);
  const wheelPullAccumRef = useRef<number>(0);
  const wheelPullResetTimerRef = useRef<number | null>(null);
  const lastPullRefreshEndRef = useRef<number>(0);

  pullDistanceRef.current = pullDistance;
  isPullRefreshingRef.current = isPullRefreshing;

  useEffect(() => {
    const refCode = readSafeUrlQueryParam('ref').toUpperCase();
    if (/^PHG-[A-Z0-9]{4,12}$/.test(refCode)) {
      try {
        window.localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, refCode);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const selectedCountry = useMemo(
    () => getCountryByCode(countryCode),
    [countryCode]
  );

  // Use auto-detected local currency unless user explicitly customized Default Currency in Settings
  const effectiveCountry: CountryInfo = useMemo(() => {
    let hasCustomCurrency = false;
    try {
      hasCustomCurrency =
        window.localStorage.getItem('pricehub_custom_currency_v1') === '1';
    } catch {
      hasCustomCurrency = false;
    }
    const desiredCurrency = (userProfile.defaultCurrency || '').trim().toUpperCase();
    if (
      !hasCustomCurrency ||
      !desiredCurrency ||
      desiredCurrency === selectedCountry.currency
    ) {
      return selectedCountry;
    }
    const matchedCurrencyCountry = COUNTRIES.find(
      (c) => c.currency === desiredCurrency
    );
    if (!matchedCurrencyCountry) return selectedCountry;
    return {
      ...selectedCountry,
      currency: matchedCurrencyCountry.currency,
      currencySymbol: matchedCurrencyCountry.currencySymbol,
      rateFromUSD: matchedCurrencyCountry.rateFromUSD,
    };
  }, [selectedCountry, userProfile.defaultCurrency]);

  const t = TRANSLATIONS[language];

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('pricehub_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  // Sync RTL / LTR direction and lang attribute on <html>
  useEffect(() => {
    const langMeta =
      LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0];
    document.documentElement.dir = langMeta.dir;
    document.documentElement.lang = langMeta.code;
  }, [language]);

  // Persist user session in localStorage & validate cleanly with server or local fallback
  useEffect(() => {
    let active = true;
    const saved = readStoredUserSession();

    const applyLocalSavedSession = () => {
      if (!active || !saved) return;
      const localRecord = localGetAccountState(saved);
      const nextSession: AuthSession = {
        ...saved,
        profile: localRecord?.profile || saved.profile,
        alerts: localRecord?.alerts || saved.alerts,
        security: localRecord?.security || saved.security,
      };
      setSession(nextSession);
      if (nextSession.profile) setUserProfile(nextSession.profile);
      if (nextSession.alerts) setAlertPreferences(nextSession.alerts);
      if (nextSession.security) setSecurityPreferences(nextSession.security);
    };

    if (saved && isLocalFallbackToken(saved.token)) {
      applyLocalSavedSession();
      setAuthChecking(false);
      return;
    }

    const headers: Record<string, string> = {};
    if (saved?.token) {
      headers.Authorization = `Bearer ${saved.token}`;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4500);

    tryFetchJson<{
      email?: string;
      token?: string;
      profile?: UserProfile;
      alerts?: AlertPreferences;
      security?: SecurityPreferences;
    }>('/api/auth/me', {
      headers,
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((result) => {
        if (!active) return;
        if (result.status === 'ok' && result.ok && result.data?.email && result.data?.token) {
          const nextSession: AuthSession = {
            email: result.data.email,
            token: result.data.token,
            profile: result.data.profile,
            alerts: result.data.alerts,
            security: result.data.security,
          };
          setSession(nextSession);
          writeStoredUserSession(nextSession);
          if (result.data.profile) setUserProfile(result.data.profile);
          if (result.data.alerts) setAlertPreferences(result.data.alerts);
          if (result.data.security) setSecurityPreferences(result.data.security);
        } else {
          applyLocalSavedSession();
        }
      })
      .catch(() => {
        applyLocalSavedSession();
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  // Silent background geolocation detection on initial load (bounded timeout)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3500);

    tryFetchJson<{ countryCode?: string | null }>('/api/geo', {
      signal: controller.signal,
    })
      .then((result) => {
        if (!active || userOverrodeGeoRef.current) return;
        if (result.status === 'ok' && result.ok) {
          const detected = result.data?.countryCode;
          if (detected && detected !== countryCode) {
            setCountryCode(detected);
          }
        }
      })
      .catch(() => {
        // Keep browser-detected country
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sessionToken = session?.token ?? '';

  // Load persisted favorites, cart, order history, and account preferences when authenticated token changes
  useEffect(() => {
    if (!sessionToken) {
      setFavorites([]);
      setCart([]);
      setOrders([]);
      return;
    }
    let active = true;

    const applyLocalAccountState = () => {
      if (!active || !session) return;
      const localRecord = localGetAccountState(session);
      if (!localRecord) return;
      if (Array.isArray(localRecord.favorites)) {
        setFavorites(localRecord.favorites);
      }
      if (Array.isArray(localRecord.orders)) {
        setOrders(localRecord.orders);
      }
      if (Array.isArray(localRecord.cart)) {
        setCart(localRecord.cart);
      }
      if (localRecord.profile) {
        setUserProfile((prev) => ({
          ...prev,
          ...localRecord.profile,
          defaultCurrency:
            localRecord.profile?.defaultCurrency ||
            prev.defaultCurrency ||
            selectedCountry.currency,
        }));
      }
      if (localRecord.alerts) {
        setAlertPreferences(localRecord.alerts);
      }
      if (localRecord.security) {
        setSecurityPreferences(localRecord.security);
      }
    };

    if (isLocalFallbackToken(sessionToken)) {
      applyLocalAccountState();
      return () => {
        active = false;
      };
    }

    tryFetchJson<{
      favorites?: ProductResult[];
      orders?: OrderRecord[];
      cart?: CartItem[];
      profile?: UserProfile;
      alerts?: AlertPreferences;
      security?: SecurityPreferences;
    }>('/api/user/state', {
      headers: {
        Authorization: `Bearer ${sessionToken}`,
      },
      cache: 'no-store',
    })
      .then((result) => {
        if (!active) return;
        if (result.status !== 'ok' || !result.ok || !result.data) {
          applyLocalAccountState();
          return;
        }
        const data = result.data;
        if (Array.isArray(data.favorites)) {
          setFavorites(data.favorites);
        }
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
        if (Array.isArray(data.cart)) {
          setCart(data.cart);
        }
        if (data.profile) {
          setUserProfile((prev) => ({
            ...prev,
            ...data.profile,
            defaultCurrency:
              data.profile?.defaultCurrency ||
              prev.defaultCurrency ||
              selectedCountry.currency,
          }));
        }
        if (data.alerts) {
          setAlertPreferences(data.alerts);
        }
        if (data.security) {
          setSecurityPreferences(data.security);
        }
      })
      .catch(() => {
        applyLocalAccountState();
      });
    return () => {
      active = false;
    };
  }, [sessionToken, selectedCountry.currency]);

  const effectiveCurrencyRef = useRef<string>(effectiveCountry.currency);
  effectiveCurrencyRef.current = effectiveCountry.currency;
  const effectiveCountryRef = useRef<CountryInfo>(effectiveCountry);
  effectiveCountryRef.current = effectiveCountry;
  const errorTitleRef = useRef<string>(t.errorTitle);
  errorTitleRef.current = t.errorTitle;
  const isLiteModeRef = useRef<boolean>(isLiteMode);
  isLiteModeRef.current = isLiteMode;
  const activeFeedSigRef = useRef<string>('');
  const isManualSearchRef = useRef<boolean>(false);

  const AUTO_LIVE_REFRESH_MS = 5 * 60 * 1000; // 300,000 ms
  const lastLiveRefreshAtRef = useRef<number>(Date.now());

  const fetchLiveShopping = useCallback(
    async (opts: {
      query: string;
      country: string;
      category: CategoryId;
      lang: LanguageCode;
      pageNum: number;
      token: string;
      lite?: boolean;
      append?: boolean;
      silent?: boolean;
      pullRefresh?: boolean;
      liveRefresh?: boolean;
      userSearch?: boolean;
    }) => {
      const isAppend = Boolean(opts.append);
      const isPullRefresh = Boolean(opts.pullRefresh);
      const isLiveRefresh = Boolean(opts.liveRefresh) || isPullRefresh;
      const isUserSearch = Boolean(opts.userSearch) && !isAppend;
      const targetCurrency = effectiveCurrencyRef.current;
      const currencyMeta = effectiveCountryRef.current;
      const cleanQuery = sanitizeSearchQuery(opts.query);
      const reqSig = `${cleanQuery}|${opts.country}|${opts.category}|${opts.lang}|${targetCurrency}|${opts.pageNum}|${Boolean(opts.lite)}|${isLiveRefresh ? 'live' : 'std'}`;

      if (isAppend) {
        if (isFetchingMoreRef.current) return;
        isFetchingMoreRef.current = true;
        if (appendAbortControllerRef.current) {
          appendAbortControllerRef.current.abort();
        }
      } else {
        if (!isPullRefresh && inFlightInitialSigRef.current === reqSig) {
          return;
        }
        inFlightInitialSigRef.current = reqSig;
        if (appendAbortControllerRef.current) {
          appendAbortControllerRef.current.abort();
          isFetchingMoreRef.current = false;
          setIsLoadingMore(false);
        }
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
      }

      const reqGen = isAppend ? requestGenRef.current : ++requestGenRef.current;
      const controller = new AbortController();
      let timedOut = false;
      const timeoutMs = opts.lite ? 11_000 : 14_500;
      const requestTimeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      if (isAppend) {
        appendAbortControllerRef.current = controller;
        setIsLoadingMore(true);
      } else {
        abortControllerRef.current = controller;
        if (isPullRefresh) {
          setIsPullRefreshing(true);
        } else if (!opts.silent) {
          setIsLoading(true);
        }
        setErrorMessage(null);
      }

      const cacheKey = buildFeedCacheKey({
        countryCode: opts.country,
        currency: targetCurrency,
        language: opts.lang,
        category: opts.category,
        query: cleanQuery,
      });

      const excludeKeys = isAppend
        ? [
            ...Array.from(seenProductKeysRef.current).filter((k) =>
              k.startsWith('canon:') || k.startsWith('sorted:')
            ),
            ...Array.from(seenProductKeysRef.current).filter(
              (k) => !k.startsWith('canon:') && !k.startsWith('sorted:')
            ),
          ].slice(0, 500)
        : undefined;

      try {
        let data: SearchResponse | null = null;
        let fromLocal7dCache = false;

        // Check 7-day search cache first for manual searches (0 API credits)
        if (cleanQuery && !isAppend && opts.pageNum === 1 && !isPullRefresh) {
          const hit7d = read7DaySearchCache(cleanQuery, currencyMeta);
          if (hit7d && hit7d.products.length > 0) {
            fromLocal7dCache = true;
            const qNow = getTavilyDailyQuotaStatus();
            data = {
              query: cleanQuery,
              countryCode: currencyMeta.code,
              countryName: currencyMeta.name,
              currency: currencyMeta.currency,
              page: 1,
              hasMore: true,
              products: hit7d.products,
              fetchedAt: hit7d.fetchedAt,
              diagnostics: {
                provider: 'cache_7d',
                cacheHit: true,
                tavilyUsedToday: qNow.used,
                tavilyDailyCap: qNow.cap,
              },
            };
          }
        }

        const allowServerTavily =
          !cleanQuery ||
          !isUserSearch ||
          opts.pageNum > 1 ||
          getTavilyDailyQuotaStatus().canCall;

        if (!data && !isLocalFallbackToken(opts.token)) {
          try {
            const res = await fetch('/api/compare', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${opts.token}`,
              },
              cache: 'no-store',
              signal: controller.signal,
              body: JSON.stringify({
                query: cleanQuery,
                countryCode: opts.country,
                category: opts.category,
                language: opts.lang,
                page: opts.pageNum,
                lite: Boolean(opts.lite),
                liveRefresh: isLiveRefresh,
                userSearch: isUserSearch && allowServerTavily,
                targetCurrency,
                excludeKeys,
                preferenceProfile: buildServerPreferenceHint(tasteProfileRef.current),
              }),
            });

            if (res.status === 401) {
              // Fall through to direct browser client API / catalog instead of dead-ending
              data = null;
            } else {
              const rawText = await res.text();
              if (res.ok && rawText.trim() && !rawText.trim().startsWith('<')) {
                try {
                  data = JSON.parse(rawText) as SearchResponse;
                } catch {
                  data = null;
                }
              }
            }
          } catch (fetchErr: unknown) {
            const isAbort = (fetchErr as { name?: string })?.name === 'AbortError';
            if (isAbort && !timedOut) {
              return;
            }
            data = null;
          }
        }

        window.clearTimeout(requestTimeoutId);

        if (!isAppend && reqGen !== requestGenRef.current) {
          return;
        }

        // Direct browser-side free RSS Home feed / capped Tavily Search + built-in catalog fallback
        if (!data || !Array.isArray(data.products) || data.products.length === 0) {
          data = await fetchDirectClientShopping({
            query: cleanQuery,
            country: currencyMeta,
            category: opts.category,
            language: opts.lang,
            page: opts.pageNum,
            lite: Boolean(opts.lite),
            userSearch: isUserSearch,
          });
        }

        if (!isAppend && reqGen !== requestGenRef.current) {
          return;
        }

        if (
          data?.diagnostics?.provider === 'tavily' &&
          typeof data.diagnostics.tavilyUsedToday === 'number'
        ) {
          recordTavilyDailyCall(data.diagnostics.tavilyUsedToday);
        }

        if (data?.diagnostics?.message) {
          console.warn(
            `[${data.diagnostics.provider === 'tavily' || data.diagnostics.provider === 'tavily_capped' || data.diagnostics.provider === 'tavily_unconfigured' ? 'Tavily Search' : 'Shopping Feed'}] ${
              data.diagnostics.status ? `HTTP ${data.diagnostics.status}: ` : ''
            }${data.diagnostics.message} — keeping comparison catalog active.`
          );
        }

        const incomingRaw = Array.isArray(data.products) ? data.products : [];
        const incoming = incomingRaw
          .map((p) => enrichProductStoreComparisons(p, currencyMeta))
          .filter((p) => Array.isArray(p.offers) && p.offers.length >= 1);
        const fetchedAt = data.fetchedAt ?? new Date().toISOString();

        if (
          cleanQuery &&
          !isAppend &&
          opts.pageNum === 1 &&
          incoming.length > 0 &&
          !fromLocal7dCache
        ) {
          write7DaySearchCache(cleanQuery, currencyMeta, incoming, fetchedAt);
        }

        if (isAppend) {
          const existingTitles = productsRef.current.map((p) => p.title);
          const { unique: fresh } = dedupeProductsWithKeys(
            incoming,
            seenProductKeysRef.current,
            existingTitles
          );
          for (const item of fresh) {
            for (const k of getProductDedupeKeys(item)) {
              seenProductKeysRef.current.add(k);
            }
          }
          let addedCount = 0;
          if (fresh.length > 0) {
            addedCount = fresh.length;
            setProducts((prev) => {
              const prevSeen = new Set<string>();
              for (const existing of prev) {
                for (const k of getProductDedupeKeys(existing)) {
                  prevSeen.add(k);
                }
              }
              const { unique: nonColliding } = dedupeProductsWithKeys(
                fresh,
                prevSeen,
                prev.map((p) => p.title)
              );
              return nonColliding.length > 0 ? [...prev, ...nonColliding] : prev;
            });
          }
          if (addedCount > 0) {
            consecutiveEmptyAppendRef.current = 0;
          } else {
            consecutiveEmptyAppendRef.current += 1;
          }
          setPage(opts.pageNum);
          setHasMore(
            Boolean(data.hasMore) && consecutiveEmptyAppendRef.current < 2
          );
        } else if (opts.silent && !isPullRefresh) {
          lastLiveRefreshAtRef.current = Date.now();
          const freshByTitle = new Map<string, ProductResult>();
          for (const item of incoming) {
            freshByTitle.set(canonicalProductTitleKey(item.title), item);
          }
          const { unique: brandNew } = dedupeProductsWithKeys(
            incoming,
            seenProductKeysRef.current,
            productsRef.current.map((p) => p.title)
          );
          for (const item of brandNew) {
            for (const k of getProductDedupeKeys(item)) {
              seenProductKeysRef.current.add(k);
            }
          }
          setProducts((prev) => {
            if (brandNew.length === 0 && prev.length > 0) {
              let priceChanged = false;
              const refreshedOnly = prev.map((existing) => {
                const refreshed = freshByTitle.get(
                  canonicalProductTitleKey(existing.title)
                );
                if (
                  refreshed &&
                  refreshed.formattedBestPrice !== existing.formattedBestPrice
                ) {
                  priceChanged = true;
                  return { ...refreshed, id: existing.id };
                }
                return existing;
              });
              if (!priceChanged) {
                return prev;
              }
              writeCachedFeed(cacheKey, {
                products: refreshedOnly,
                fetchedAt,
                hasMore: Boolean(data.hasMore),
              });
              return refreshedOnly;
            }

            const markedBrandNew = brandNew.map((item) => ({
              ...item,
              freshnessTier: 'new_minutes' as const,
              isNewListing: !cleanQuery || Boolean(item.isNewListing),
              badgeLabel: item.badgeLabel || (!cleanQuery ? 'New Deal' : undefined),
            }));

            const mergedResult = dedupeProductsWithKeys([
              ...markedBrandNew,
              ...prev.map((existing) => {
                const refreshed = freshByTitle.get(
                  canonicalProductTitleKey(existing.title)
                );
                return refreshed ? { ...refreshed, id: existing.id } : existing;
              }),
            ]);
            seenProductKeysRef.current = mergedResult.seenKeys;
            if (mergedResult.unique.length > 0) {
              writeCachedFeed(cacheKey, {
                products: mergedResult.unique,
                fetchedAt,
                hasMore: Boolean(data.hasMore),
              });
            }
            return mergedResult.unique;
          });
        } else {
          lastLiveRefreshAtRef.current = Date.now();
          const { unique: uniqueInitial, seenKeys: nextSeen } =
            dedupeProductsWithKeys(incoming);
          seenProductKeysRef.current = nextSeen;
          consecutiveEmptyAppendRef.current = 0;
          setProducts(uniqueInitial);
          setPage(1);
          setHasMore(Boolean(data.hasMore));
          setIsLoading(false);
          setIsPullRefreshing(false);
          setPullDistance(0);
          setErrorMessage(null);
          if (uniqueInitial.length > 0) {
            writeCachedFeed(cacheKey, {
              products: uniqueInitial,
              fetchedAt,
              hasMore: Boolean(data.hasMore),
            });
            if (cleanQuery) {
              write7DaySearchCache(cleanQuery, currencyMeta, uniqueInitial, fetchedAt);
            }
          }
        }
      } catch (err: unknown) {
        window.clearTimeout(requestTimeoutId);
        const isAbort = (err as { name?: string })?.name === 'AbortError';
        if (isAbort && !timedOut) {
          return;
        }
        if (!isAppend && reqGen !== requestGenRef.current) {
          return;
        }

        // Always keep user feed populated via local catalog fallback instead of ever showing an empty screen
        if (!isAppend && !opts.silent) {
          const fallbackCached = await readCachedFeedAsync(cacheKey, true);
          if (fallbackCached && fallbackCached.products.length > 0) {
            const enrichedFallback = dedupeProductsWithKeys(
              fallbackCached.products
                .map((p) => enrichProductStoreComparisons(p, currencyMeta))
                .filter((p) => Array.isArray(p.offers) && p.offers.length >= 1)
            );
            if (enrichedFallback.unique.length > 0) {
              seenProductKeysRef.current = enrichedFallback.seenKeys;
              setProducts(enrichedFallback.unique);
              setHasMore(fallbackCached.hasMore);
              setErrorMessage(null);
              return;
            }
          }

          const localFallback = getFallbackCatalogProducts({
            country: currencyMeta,
            category: opts.category,
            query: cleanQuery,
            page: 1,
            pageSize: 18,
          });
          const dedupedFallback = dedupeProductsWithKeys(localFallback.products);
          seenProductKeysRef.current = dedupedFallback.seenKeys;
          setProducts(dedupedFallback.unique);
          setHasMore(localFallback.hasMore);
          setErrorMessage(null);
        }
      } finally {
        window.clearTimeout(requestTimeoutId);
        if (isAppend) {
          if (appendAbortControllerRef.current === controller) {
            isFetchingMoreRef.current = false;
            setIsLoadingMore(false);
          }
        } else {
          if (inFlightInitialSigRef.current === reqSig) {
            inFlightInitialSigRef.current = null;
          }
          if (isPullRefresh) {
            lastPullRefreshEndRef.current = Date.now();
            wheelPullAccumRef.current = 0;
            setIsPullRefreshing(false);
            setPullDistance(0);
          }
          if (abortControllerRef.current === controller) {
            setIsLoading(false);
            setIsPullRefreshing(false);
            setPullDistance(0);
          }
        }
      }
    },
    []
  );

  // Instant 0ms localStorage + flicker-free IndexedDB hydration & live background sync
  useEffect(() => {
    if (!sessionToken) {
      activeFeedSigRef.current = '';
      return;
    }

    const feedSig = `${sessionToken}|${countryCode}|${effectiveCountry.currency}|${language}|${activeCategory}|${activeSearchQuery}`;
    if (activeFeedSigRef.current === feedSig) {
      return;
    }
    activeFeedSigRef.current = feedSig;

    let active = true;
    consecutiveEmptyAppendRef.current = 0;
    setPage(1);
    setHasMore(true);

    const pendingManualSearch = isManualSearchRef.current;
    isManualSearchRef.current = false;

    const cacheKey = buildFeedCacheKey({
      countryCode,
      currency: effectiveCountry.currency,
      language,
      category: activeCategory,
      query: activeSearchQuery,
    });
    const cached = readCachedFeed(cacheKey);
    const validCached = dedupeProductsWithKeys(
      (cached?.products ?? [])
        .map((p) => enrichProductStoreComparisons(p, effectiveCountryRef.current))
        .filter((p) => Array.isArray(p.offers) && p.offers.length >= 1)
    );
    if (cached && validCached.unique.length > 0) {
      seenProductKeysRef.current = validCached.seenKeys;
      setProducts(validCached.unique);
      setHasMore(cached.hasMore);
      setErrorMessage(null);
      setIsLoading(false);
      setIsPullRefreshing(false);
      setPullDistance(0);
      if (!activeSearchQuery || pendingManualSearch) {
        fetchLiveShopping({
          query: activeSearchQuery,
          country: countryCode,
          category: activeCategory,
          lang: language,
          pageNum: 1,
          token: sessionToken,
          lite: isLiteModeRef.current,
          silent: true,
          userSearch: pendingManualSearch,
        });
      }
      return () => {
        active = false;
      };
    }

    // Show immediate 0-second local catalog items matching current category/query right away,
    // while checking IndexedDB & syncing live marketplace listings in parallel without blanking the screen
    const instantCatalog = getFallbackCatalogProducts({
      country: effectiveCountryRef.current,
      category: activeCategory,
      query: activeSearchQuery,
      page: 1,
      pageSize: 18,
    });
    const instantDeduped = dedupeProductsWithKeys(instantCatalog.products);
    if (instantDeduped.unique.length > 0) {
      seenProductKeysRef.current = instantDeduped.seenKeys;
      setProducts(instantDeduped.unique);
      setHasMore(instantCatalog.hasMore);
      setErrorMessage(null);
      setIsLoading(false);
    } else {
      seenProductKeysRef.current = new Set<string>();
      setProducts([]);
      setErrorMessage(null);
      setIsLoading(true);
    }

    void (async () => {
      const idbCached = await readCachedFeedAsync(cacheKey);
      if (!active) return;

      const validIdb = dedupeProductsWithKeys(
        (idbCached?.products ?? [])
          .map((p) => enrichProductStoreComparisons(p, effectiveCountryRef.current))
          .filter((p) => Array.isArray(p.offers) && p.offers.length >= 1)
      );
      if (idbCached && validIdb.unique.length > 0) {
        seenProductKeysRef.current = validIdb.seenKeys;
        setProducts(validIdb.unique);
        setHasMore(idbCached.hasMore);
        setErrorMessage(null);
        setIsLoading(false);
        setIsPullRefreshing(false);
        setPullDistance(0);
        fetchLiveShopping({
          query: activeSearchQuery,
          country: countryCode,
          category: activeCategory,
          lang: language,
          pageNum: 1,
          token: sessionToken,
          lite: isLiteModeRef.current,
          silent: true,
          userSearch: pendingManualSearch,
        });
        return;
      }

      fetchLiveShopping({
        query: activeSearchQuery,
        country: countryCode,
        category: activeCategory,
        lang: language,
        pageNum: 1,
        token: sessionToken,
        lite: isLiteModeRef.current,
        silent: instantDeduped.unique.length > 0,
        userSearch: pendingManualSearch,
      });
    })();

    return () => {
      active = false;
    };
  }, [
    sessionToken,
    activeSearchQuery,
    countryCode,
    effectiveCountry.currency,
    activeCategory,
    language,
    fetchLiveShopping,
  ]);

  // Automatic 5-Minute Live Feed Refresh (300,000 ms) — fetches newly uploaded marketplace items smoothly without interrupting the user
  useEffect(() => {
    if (!sessionToken) return;

    const runAutoLiveRefresh = () => {
      if (document.visibilityState === 'hidden') return;
      if (isPullRefreshingRef.current || inFlightInitialSigRef.current) return;
      lastLiveRefreshAtRef.current = Date.now();
      fetchLiveShopping({
        query: activeSearchQuery,
        country: countryCode,
        category: activeCategory,
        lang: language,
        pageNum: 1,
        token: sessionToken,
        lite: isLiteModeRef.current,
        silent: true,
        liveRefresh: true,
      });
    };

    const intervalId = window.setInterval(
      runAutoLiveRefresh,
      AUTO_LIVE_REFRESH_MS
    );

    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastLiveRefreshAtRef.current >= AUTO_LIVE_REFRESH_MS
      ) {
        runAutoLiveRefresh();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    sessionToken,
    activeSearchQuery,
    countryCode,
    activeCategory,
    language,
    AUTO_LIVE_REFRESH_MS,
    fetchLiveShopping,
  ]);

  const triggerPullRefresh = useCallback(() => {
    if (!session || isPullRefreshingRef.current) return;
    const rateCheck = refreshRateLimiterRef.current.checkAndRecord();
    if (!rateCheck.allowed) {
      setPullDistance(0);
      setIsPullRefreshing(false);
      setErrorMessage(
        `Too many refresh requests. Please wait ${rateCheck.retryAfterSec}s before refreshing again.`
      );
      return;
    }
    // Automatic cache-reset mechanism on explicit refresh so stale/failed responses clear immediately
    clearFeedCache();
    seenProductKeysRef.current = new Set<string>();
    consecutiveEmptyAppendRef.current = 0;
    setErrorMessage(null);
    setPage(1);
    setHasMore(true);
    setPullDistance(PULL_TRIGGER_PX);
    fetchLiveShopping({
      query: activeSearchQuery,
      country: countryCode,
      category: activeCategory,
      lang: language,
      pageNum: 1,
      token: session.token,
      lite: isLiteMode,
      pullRefresh: true,
      liveRefresh: true,
    });
  }, [
    session,
    activeSearchQuery,
    countryCode,
    activeCategory,
    language,
    isLiteMode,
    fetchLiveShopping,
  ]);

  // Smooth Pull-to-Refresh gesture on Home tab (touch pull + safe top-of-screen trackpad/wheel pull)
  useEffect(() => {
    if (!session || activeTab !== 'home') {
      wheelPullAccumRef.current = 0;
      setPullDistance(0);
      setIsPullRefreshing(false);
      return;
    }
    const modalOpen = Boolean(detailProduct) || Boolean(checkoutState);
    if (modalOpen) {
      wheelPullAccumRef.current = 0;
      setPullDistance(0);
      return;
    }

    const onTouchStart = (e: TouchEvent) => {
      if (isPullRefreshingRef.current) return;
      if (window.scrollY <= 1 && e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
      } else {
        touchStartYRef.current = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isPullRefreshingRef.current || touchStartYRef.current === null) return;
      if (window.scrollY > 1) {
        touchStartYRef.current = null;
        if (pullDistanceRef.current !== 0) setPullDistance(0);
        return;
      }
      const delta = e.touches[0].clientY - touchStartYRef.current;
      if (delta > 10) {
        setPullDistance(Math.min(88, delta * 0.48));
      } else if (pullDistanceRef.current !== 0) {
        setPullDistance(0);
      }
    };

    const onTouchEnd = () => {
      if (touchStartYRef.current === null) return;
      touchStartYRef.current = null;
      if (isPullRefreshingRef.current) return;
      if (pullDistanceRef.current >= PULL_TRIGGER_PX) {
        triggerPullRefresh();
      } else {
        setPullDistance(0);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (isPullRefreshingRef.current) return;
      if (Date.now() - lastPullRefreshEndRef.current < 3000) return;

      if (window.scrollY > 1 || e.deltaY >= 0) {
        if (wheelPullAccumRef.current > 0) {
          wheelPullAccumRef.current = 0;
          if (touchStartYRef.current === null) {
            setPullDistance(0);
          }
        }
        return;
      }

      if (e.deltaY > -4) return;
      wheelPullAccumRef.current = Math.min(
        88,
        wheelPullAccumRef.current + Math.min(24, Math.abs(e.deltaY) * 0.32)
      );
      setPullDistance(wheelPullAccumRef.current);

      if (wheelPullResetTimerRef.current !== null) {
        window.clearTimeout(wheelPullResetTimerRef.current);
      }

      if (wheelPullAccumRef.current >= PULL_TRIGGER_PX) {
        wheelPullAccumRef.current = 0;
        triggerPullRefresh();
        return;
      }

      wheelPullResetTimerRef.current = window.setTimeout(() => {
        wheelPullAccumRef.current = 0;
        if (!isPullRefreshingRef.current && touchStartYRef.current === null) {
          setPullDistance(0);
        }
      }, 260);
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('wheel', onWheel);
      if (wheelPullResetTimerRef.current !== null) {
        window.clearTimeout(wheelPullResetTimerRef.current);
        wheelPullResetTimerRef.current = null;
      }
    };
  }, [session, activeTab, detailProduct, checkoutState, triggerPullRefresh]);

  // Smooth Infinite Scroll (IntersectionObserver + scroll fallback so batches always load reliably)
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !session ||
      activeTab !== 'home' ||
      !sentinel ||
      isLoading ||
      !hasMore
    ) {
      return;
    }

    const triggerLoadMore = () => {
      if (isFetchingMoreRef.current || isLoading || !hasMore) return;
      fetchLiveShopping({
        query: activeSearchQuery,
        country: countryCode,
        category: activeCategory,
        lang: language,
        pageNum: page + 1,
        token: session.token,
        lite: isLiteMode,
        append: true,
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          triggerLoadMore();
        }
      },
      { rootMargin: '650px 0px' }
    );

    let scrollRaf: number | null = null;
    const onScrollCheck = () => {
      if (scrollRaf !== null) return;
      scrollRaf = window.requestAnimationFrame(() => {
        scrollRaf = null;
        const nearBottom =
          window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 750;
        if (nearBottom) {
          triggerLoadMore();
        }
      });
    };

    observer.observe(sentinel);
    window.addEventListener('scroll', onScrollCheck, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScrollCheck);
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf);
      }
    };
  }, [
    session,
    activeTab,
    activeSearchQuery,
    countryCode,
    activeCategory,
    language,
    isLiteMode,
    page,
    hasMore,
    isLoading,
    fetchLiveShopping,
  ]);

  const handleManualLanguageSelect = (lang: LanguageCode) => {
    userOverrodeGeoRef.current = true;
    setLanguage(lang);
  };

  const handleSelectCountry = useCallback(
    (nextCode: string) => {
      userOverrodeGeoRef.current = true;
      const nextCountry = getCountryByCode(nextCode);
      try {
        window.localStorage.removeItem('pricehub_custom_currency_v1');
      } catch {
        // Ignore storage errors
      }
      clearFeedCache();
      seenProductKeysRef.current = new Set<string>();
      consecutiveEmptyAppendRef.current = 0;
      setCountryCode(nextCountry.code);
      setUserProfile((prev) => {
        const updated = { ...prev, defaultCurrency: nextCountry.currency };
        if (session) {
          const nextSess = { ...session, profile: updated };
          setSession(nextSess);
          writeStoredUserSession(nextSess);
        }
        return updated;
      });
    },
    [session]
  );

  const triggerSearchForQuery = (rawQuery: string) => {
    if (!session) return;
    setActiveTab('home');
    const clean = sanitizeSearchQuery(rawQuery);
    if (!clean) {
      setInputQuery('');
      setActiveSearchQuery('');
      return;
    }

    const rateCheck = searchRateLimiterRef.current.checkAndRecord();
    if (!rateCheck.allowed) {
      setErrorMessage(
        `Search rate limit reached. Please wait ${rateCheck.retryAfterSec}s before searching again.`
      );
      return;
    }

    setTasteProfile((prev) => recordSearchSignal(prev, clean, activeCategory));
    setInputQuery(clean);
    if (clean === activeSearchQuery) {
      setPage(1);
      setHasMore(true);
      fetchLiveShopping({
        query: clean,
        country: countryCode,
        category: activeCategory,
        lang: language,
        pageNum: 1,
        token: session.token,
        lite: isLiteMode,
        userSearch: true,
      });
      return;
    }
    isManualSearchRef.current = true;
    setActiveSearchQuery(clean);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerSearchForQuery(inputQuery);
  };

  const handleVoiceSearch = (transcript: string) => {
    triggerSearchForQuery(transcript);
  };

  const handleClearSearch = () => {
    setActiveTab('home');
    setInputQuery('');
    setActiveSearchQuery('');
    setActiveCategory('all');
    setActiveService(null);
    setSortBy(null);
  };

  const handleSelectCategory = (cat: CategoryId) => {
    setTasteProfile((prev) => recordCategorySignal(prev, cat));
    setActiveTab('home');
    setInputQuery('');
    setActiveSearchQuery('');
    setActiveCategory(cat);
  };

  const handleSelectService = (svc: QuickServiceId) => {
    setActiveTab('home');
    setActiveService((prev) => (prev === svc ? null : svc));

    if (svc === 'top_ranking') {
      setSortBy('highest_rated');
    } else if (svc === 'best_price') {
      setSortBy('lowest_price');
    } else if (svc === 'new_arrivals') {
      setSortBy(null);
      triggerPullRefresh();
    } else if (svc === 'ready_to_ship') {
      setSortBy(null);
      if (activeSearchQuery) {
        setInputQuery('');
        setActiveSearchQuery('');
      } else {
        triggerPullRefresh();
      }
    }
  };

  const savedTitleSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of favorites) {
      set.add(item.id);
      const norm = canonicalProductTitleKey(item.title);
      if (norm) set.add(`t:${norm}`);
    }
    return set;
  }, [favorites]);

  const isProductSaved = useCallback(
    (product: ProductResult) => {
      if (savedTitleSet.has(product.id)) return true;
      const norm = canonicalProductTitleKey(product.title);
      return Boolean(norm && savedTitleSet.has(`t:${norm}`));
    },
    [savedTitleSet]
  );

  const favoritesRef = useRef<ProductResult[]>(favorites);
  favoritesRef.current = favorites;

  const handleToggleSave = useCallback(
    async (product: ProductResult) => {
      if (!session) return;
      const normTarget = canonicalProductTitleKey(product.title);
      const prev = favoritesRef.current;
      const exists = prev.some(
        (item) =>
          item.id === product.id ||
          (normTarget && canonicalProductTitleKey(item.title) === normTarget)
      );
      const nextFavorites = exists
        ? prev.filter(
            (item) =>
              item.id !== product.id &&
              (!normTarget || canonicalProductTitleKey(item.title) !== normTarget)
          )
        : [product, ...prev];

      if (!exists) {
        setTasteProfile((cur) =>
          recordProductInteractionSignal(cur, product, products, 2.0)
        );
      }

      favoritesRef.current = nextFavorites;
      setFavorites(nextFavorites);
      localSyncAccountData(session, { favorites: nextFavorites });

      if (!isLocalFallbackToken(session.token)) {
        try {
          await fetch('/api/user/favorites', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify({ favorites: nextFavorites }),
          });
        } catch {
          // Optimistic update preserved locally
        }
      }
    },
    [session]
  );

  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;

  const syncCartToServer = useCallback(
    async (nextCart: CartItem[]) => {
      if (!session) return;
      localSyncAccountData(session, { cart: nextCart });
      if (isLocalFallbackToken(session.token)) return;
      try {
        await fetch('/api/user/cart', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ cart: nextCart }),
        });
      } catch {
        // Keep optimistic cart state locally
      }
    },
    [session]
  );

  const handleAddToCart = useCallback(
    (product: ProductResult, storeIndex = 0, quantity = 1) => {
      const safeStoreIndex = Math.max(
        0,
        Math.min(product.offers.length - 1, storeIndex)
      );
      const storeName =
        product.offers[safeStoreIndex]?.storeName ?? product.bestStore;
      const normTitle = canonicalProductTitleKey(product.title);
      const prev = cartRef.current;
      const existingIdx = prev.findIndex(
        (item) =>
          canonicalProductTitleKey(item.product.title) === normTitle &&
          (item.product.offers[item.storeIndex]?.storeName ?? '') === storeName
      );

      let nextCart: CartItem[];
      if (existingIdx >= 0) {
        nextCart = prev.map((item, idx) =>
          idx === existingIdx
            ? { ...item, quantity: Math.min(20, item.quantity + quantity) }
            : item
        );
      } else {
        const newItem: CartItem = {
          id: `${normTitle || product.id}-${storeName}-${Date.now()}`,
          product,
          storeIndex: safeStoreIndex,
          quantity: Math.max(1, Math.min(20, quantity)),
        };
        nextCart = [newItem, ...prev];
      }

      cartRef.current = nextCart;
      setCart(nextCart);
      setTasteProfile((cur) =>
        recordProductInteractionSignal(cur, product, products, 2.5)
      );
      syncCartToServer(nextCart);
    },
    [syncCartToServer, products]
  );

  const handleUpdateCartQuantity = useCallback(
    (cartItemId: string, delta: number) => {
      const nextCart = cartRef.current
        .map((item) =>
          item.id === cartItemId
            ? {
                ...item,
                quantity: Math.max(0, Math.min(20, item.quantity + delta)),
              }
            : item
        )
        .filter((item) => item.quantity > 0);
      cartRef.current = nextCart;
      setCart(nextCart);
      syncCartToServer(nextCart);
    },
    [syncCartToServer]
  );

  const handleSelectCartStore = useCallback(
    (cartItemId: string, storeIndex: number) => {
      const nextCart = cartRef.current.map((item) =>
        item.id === cartItemId ? { ...item, storeIndex } : item
      );
      cartRef.current = nextCart;
      setCart(nextCart);
      syncCartToServer(nextCart);
    },
    [syncCartToServer]
  );

  const handleRemoveCartItem = useCallback(
    (cartItemId: string) => {
      const nextCart = cartRef.current.filter((item) => item.id !== cartItemId);
      cartRef.current = nextCart;
      setCart(nextCart);
      syncCartToServer(nextCart);
    },
    [syncCartToServer]
  );

  const handleClearCart = useCallback(() => {
    cartRef.current = [];
    setCart([]);
    syncCartToServer([]);
  }, [syncCartToServer]);

  const handleSaveProfile = async (nextProfile: UserProfile) => {
    if (!session) return;
    let savedProfile: UserProfile;
    if (isLocalFallbackToken(session.token)) {
      savedProfile = localUpdateProfile(session, nextProfile);
    } else {
      const result = await tryFetchJson<{
        error?: string;
        profile?: UserProfile;
      }>('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(nextProfile),
      });
      if (result.status === 'unavailable') {
        savedProfile = localUpdateProfile(session, nextProfile);
      } else {
        if (!result.ok || !result.data.profile) {
          throw new Error(result.data?.error || 'Could not update profile.');
        }
        savedProfile = result.data.profile;
      }
    }
    setUserProfile(savedProfile);
    if (savedProfile.defaultCurrency) {
      try {
        window.localStorage.setItem('pricehub_custom_currency_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (savedProfile.defaultCurrency !== userProfile.defaultCurrency) {
      clearFeedCache();
    }
    const updatedSession: AuthSession = {
      ...session,
      email: savedProfile.email || session.email,
      profile: savedProfile,
    };
    setSession(updatedSession);
    writeStoredUserSession(updatedSession);
  };

  const handleUpdateAlerts = async (nextAlerts: AlertPreferences) => {
    setAlertPreferences(nextAlerts);
    if (!session) return;
    localSyncAccountData(session, { alerts: nextAlerts });
    if (isLocalFallbackToken(session.token)) return;
    try {
      await fetch('/api/user/alerts', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify(nextAlerts),
      });
    } catch {
      // Keep local optimistic preference
    }
  };

  const handleToggleTwoFactor = async (enabled: boolean) => {
    const nextSec = { twoFactorEnabled: enabled };
    setSecurityPreferences(nextSec);
    if (!session) return;
    localSyncAccountData(session, { security: nextSec });
    if (isLocalFallbackToken(session.token)) return;
    try {
      await fetch('/api/user/security', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ twoFactorEnabled: enabled }),
      });
    } catch {
      // Keep optimistic toggle
    }
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ) => {
    if (!session) return;
    const identifier = (
      userProfile.email ||
      session.email ||
      session.phone ||
      ''
    )
      .trim()
      .toLowerCase();
    const currentPasswordHash = currentPassword
      ? await sha256HashPassword(identifier, currentPassword)
      : '';
    const newPasswordHash = await sha256HashPassword(identifier, newPassword);

    if (isLocalFallbackToken(session.token)) {
      const localRes = await localChangePassword({
        session,
        currentPasswordHash,
        newPasswordHash,
      });
      if (!localRes.ok) {
        throw new Error(localRes.error || 'Could not update password.');
      }
      return;
    }

    const result = await tryFetchJson<{ error?: string }>('/api/auth/password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        currentPasswordHash,
        newPasswordHash,
      }),
    });
    if (result.status === 'unavailable') {
      const localRes = await localChangePassword({
        session,
        currentPasswordHash,
        newPasswordHash,
      });
      if (!localRes.ok) {
        throw new Error(localRes.error || 'Could not update password.');
      }
      return;
    }
    if (!result.ok) {
      throw new Error(result.data?.error || 'Could not update password.');
    }
  };

  const handleClearSearchHistory = async () => {
    if (!session) return;
    setInputQuery('');
    setActiveSearchQuery('');
    try {
      await fetch('/api/user/security', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ clearSearchHistory: true }),
      });
    } catch {
      // Ignore network errors
    }
  };

  const handleClearAppCache = () => {
    clearFeedCache();
  };

  const handleLogout = async () => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    if (appendAbortControllerRef.current) appendAbortControllerRef.current.abort();
    writeStoredUserSession(null);
    setSession(null);
    setProducts([]);
    setFavorites([]);
    setCart([]);
    setOrders([]);
    setDetailProduct(null);
    setCheckoutState(null);
    setActiveTab('home');
    setInputQuery('');
    setActiveSearchQuery('');
    setActiveCategory('all');
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
  };

  const handleAppInstalled = useCallback(() => {
    const nextState = markAppInstalledForReview();
    setAppReviewsState(nextState);
    if (!nextState.hasSubmitted) {
      window.setTimeout(() => {
        setAppReviewTrigger('installed');
        setAppReviewOpen(true);
      }, 650);
    }
  }, []);

  useEffect(() => {
    const onNativeAppInstalled = () => {
      handleAppInstalled();
    };
    window.addEventListener('appinstalled', onNativeAppInstalled);
    return () => {
      window.removeEventListener('appinstalled', onNativeAppInstalled);
    };
  }, [handleAppInstalled]);

  // Polite dwell-based App Review prompt after >= 18s of active authenticated usage if never submitted or dismissed
  useEffect(() => {
    if (
      !session ||
      appReviewsState.hasSubmitted ||
      appReviewsState.promptDismissedAt ||
      appReviewOpen
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (!detailProduct && !checkoutState) {
        setAppReviewTrigger('dwell');
        setAppReviewOpen(true);
      }
    }, 18_000);
    return () => window.clearTimeout(timer);
  }, [
    session,
    appReviewsState.hasSubmitted,
    appReviewsState.promptDismissedAt,
    appReviewOpen,
    detailProduct,
    checkoutState,
  ]);

  const appRatingAvg = useMemo(
    () => computeAverageAppRating(appReviewsState.reviews),
    [appReviewsState.reviews]
  );

  const sortedProducts = useMemo(() => {
    const trimmedSearch = activeSearchQuery.trim();
    // Verified Available Stores Only (>= 1 verified in-stock store) + strict canonical deduplication
    const verifiedOnly = products.filter(
      (p) => Array.isArray(p.offers) && p.offers.length >= 1
    );
    const baseProducts = dedupeProductsWithKeys(verifiedOnly).unique;

    if (sortBy === 'lowest_price' || sortBy === 'highest_rated') {
      const unique = [...baseProducts];
      if (sortBy === 'lowest_price') {
        unique.sort((a, b) => a.bestPrice - b.bestPrice);
      } else {
        unique.sort((a, b) => {
          if (b.rating !== a.rating) return b.rating - a.rating;
          return b.reviewCount - a.reviewCount;
        });
      }
      return unique;
    }

    if (trimmedSearch) {
      return [...baseProducts].sort(
        (a, b) =>
          scoreRelatedSearchMatch(b.title, trimmedSearch) -
          scoreRelatedSearchMatch(a.title, trimmedSearch)
      );
    }

    return rankSmartFeed(baseProducts, tasteProfile, {
      isDefaultHome: !trimmedSearch && activeCategory === 'all',
    });
  }, [products, sortBy, tasteProfile, activeSearchQuery, activeCategory]);

  const cartItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  return (
    <>
      {authChecking ? (
        <div className="min-h-screen flex flex-col bg-[#EAEDED] dark:bg-[#0F1111] text-[#0F1111] dark:text-zinc-100">
          <Navbar
            query={inputQuery}
            onQueryChange={setInputQuery}
            onSearchSubmit={(e) => e.preventDefault()}
            onVoiceSearch={() => {}}
            onClearSearch={() => {}}
            countryCode={countryCode}
            onSelectCountry={handleSelectCountry}
            language={language}
            onSelectLanguage={handleManualLanguageSelect}
            isDark={isDark}
            onToggleDark={() => setIsDark((prev) => !prev)}
            t={t}
          />
          <div className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-6">
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
                <ProductSkeleton key={idx} />
              ))}
            </div>
          </div>
        </div>
      ) : !session ? (
        /* Step 2: Dual Phone OTP & Email/Password Login Gate */
        <AuthGate
          detectedCountryCode={countryCode}
          defaultCurrency={effectiveCountry.currency}
          isDark={isDark}
          onToggleDark={() => setIsDark((prev) => !prev)}
          onAuthenticated={(newSession) => {
            writeStoredUserSession(newSession);
            setSession(newSession);
            if (newSession.profile) setUserProfile(newSession.profile);
            if (newSession.alerts) setAlertPreferences(newSession.alerts);
            if (newSession.security) setSecurityPreferences(newSession.security);
            setActiveTab('home');
          }}
        />
      ) : (
        /* Authentic Amazon-Styled Authenticated App Shell */
        <div className="min-h-screen flex flex-col bg-[#EAEDED] dark:bg-[#0F1111] text-[#0F1111] dark:text-zinc-100 transition-colors pb-18">
          <Navbar
            query={inputQuery}
            onQueryChange={setInputQuery}
            onSearchSubmit={handleSearchSubmit}
            onVoiceSearch={handleVoiceSearch}
            onClearSearch={handleClearSearch}
            countryCode={countryCode}
            onSelectCountry={handleSelectCountry}
            language={language}
            onSelectLanguage={handleManualLanguageSelect}
            isDark={isDark}
            onToggleDark={() => setIsDark((prev) => !prev)}
            onAppInstalled={handleAppInstalled}
            t={t}
          />

          {activeTab === 'home' && (
            <HeroSection
              activeCategory={activeCategory}
              activeService={activeService}
              onSelectCategory={handleSelectCategory}
              onSelectService={handleSelectService}
              t={t}
            />
          )}

          <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-4">
            {activeTab === 'home' ? (
              <>
                {/* Pull-to-Refresh Spinner Pill (cleanly shown during active pull/refresh, hides immediately when done) */}
                {(pullDistance > 8 || isPullRefreshing) && !isLoading && (
                  <div
                    className="overflow-hidden flex items-center justify-center transition-[height,opacity] duration-150"
                    style={{
                      height: isPullRefreshing
                        ? 48
                        : Math.max(0, Math.round(pullDistance)),
                      opacity: isPullRefreshing
                        ? 1
                        : Math.min(1, pullDistance / PULL_TRIGGER_PX),
                    }}
                    aria-live="polite"
                  >
                    <div className="badge-amazon-amber inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold">
                      {isPullRefreshing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F1111]" />
                          <span>{t.refreshingDeals}</span>
                        </>
                      ) : (
                        <>
                          <ArrowDown
                            className={`w-3.5 h-3.5 text-[#0F1111] transition-transform duration-150 ${
                              pullDistance >= PULL_TRIGGER_PX ? 'rotate-180' : ''
                            }`}
                          />
                          <span>
                            {pullDistance >= PULL_TRIGGER_PX
                              ? t.releaseToRefresh
                              : t.pullToRefresh}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* "Just For You" Section Header & Sort Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activeSearchQuery.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#232F3E] dark:text-[#FFD814] hover:underline cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                        <span>{t.backToTrending}</span>
                      </button>
                    )}

                    <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#0F1111] dark:text-zinc-50 truncate">
                      {activeSearchQuery.length > 0
                        ? `${t.resultsFor} "${activeSearchQuery}"`
                        : t.justForYou}
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={triggerPullRefresh}
                      disabled={isPullRefreshing || isLoading}
                      aria-label={t.refreshLiveDeals}
                      title={t.refreshLiveDeals}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 text-xs font-bold text-[#131921] dark:text-zinc-200 hover:bg-[#FFF8EB] hover:border-[#FF9900] dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[#FF9900] ${
                          isPullRefreshing ? 'animate-spin' : ''
                        }`}
                      />
                      <span>{t.refreshLiveDeals}</span>
                    </button>

                    <div
                      className="inline-flex items-center p-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 shrink-0"
                      role="group"
                      aria-label={t.sortBy}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSortBy((prev) =>
                            prev === 'lowest_price' ? null : 'lowest_price'
                          )
                        }
                        className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          sortBy === 'lowest_price'
                            ? 'btn-amazon-yellow font-bold'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-[#0F1111] dark:hover:text-zinc-200'
                        }`}
                      >
                        {t.lowestPrice}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSortBy((prev) =>
                            prev === 'highest_rated' ? null : 'highest_rated'
                          )
                        }
                        className={`px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          sortBy === 'highest_rated'
                            ? 'btn-amazon-yellow font-bold'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-[#0F1111] dark:hover:text-zinc-200'
                        }`}
                      >
                        {t.highestRated}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Loading Skeletons (2 cols mobile, 4 cols desktop) */}
                {isLoading && (
                  <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
                      <ProductSkeleton key={idx} />
                    ))}
                  </div>
                )}

                {/* Error State */}
                {!isLoading && errorMessage && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 text-center max-w-xl mx-auto my-8">
                    <AlertCircle className="w-8 h-8 text-[#CC0C39] mx-auto mb-3" />
                    <h2 className="font-display text-base font-semibold text-[#0F1111] dark:text-zinc-100">
                      {t.errorTitle}
                    </h2>
                    <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                      {errorMessage}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        fetchLiveShopping({
                          query: activeSearchQuery,
                          country: countryCode,
                          category: activeCategory,
                          lang: language,
                          pageNum: 1,
                          token: session.token,
                          lite: isLiteMode,
                        })
                      }
                      className="btn-amazon-orange mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer"
                    >
                      <span>{t.retryButton}</span>
                    </button>
                  </div>
                )}

                {/* Empty State */}
                {!isLoading && !errorMessage && sortedProducts.length === 0 && (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center max-w-lg mx-auto my-8">
                    <SearchX className="w-9 h-9 text-zinc-400 mx-auto mb-3" />
                    <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {t.noResultsTitle}
                    </h2>
                    <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
                      {t.noResultsBody}
                    </p>
                  </div>
                )}

                {/* "Just For You" Infinite Product Grid (2 cols mobile, 4 cols desktop) */}
                {!isLoading && !errorMessage && sortedProducts.length > 0 && (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                      {sortedProducts.map((product, idx) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          index={idx}
                          isSaved={isProductSaved(product)}
                          isLiteMode={isLiteMode}
                          reviewVersion={reviewVersion}
                          onOpenDetail={(p) => {
                            setTasteProfile((prev) =>
                              recordProductInteractionSignal(
                                prev,
                                p,
                                sortedProducts,
                                1.8
                              )
                            );
                            setDetailProduct(p);
                          }}
                          onToggleSave={handleToggleSave}
                          onOrderNow={(p) => {
                            setTasteProfile((prev) =>
                              recordProductInteractionSignal(
                                prev,
                                p,
                                sortedProducts,
                                3.0
                              )
                            );
                            setCheckoutState({
                              product: p,
                              storeIndex: 0,
                              quantity: 1,
                              isCart: false,
                            });
                          }}
                          t={t}
                        />
                      ))}
                    </div>

                    {isLoadingMore && (
                      <div className="mt-5 space-y-4">
                        <div className="flex items-center justify-center">
                          <div className="badge-amazon-amber inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F1111]" />
                            <span>{t.loadingMoreComparisons}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
                          {[0, 1, 2, 3].map((idx) => (
                            <ProductSkeleton key={`more-${idx}`} />
                          ))}
                        </div>
                      </div>
                    )}

                    {!isLoadingMore && hasMore && sortedProducts.length > 0 && (
                      <div className="mt-6 flex justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (isFetchingMoreRef.current) return;
                            fetchLiveShopping({
                              query: activeSearchQuery,
                              country: countryCode,
                              category: activeCategory,
                              lang: language,
                              pageNum: page + 1,
                              token: session.token,
                              lite: isLiteMode,
                              append: true,
                            });
                          }}
                          className="btn-amazon-orange px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-all"
                        >
                          {t.loadMoreProducts}
                        </button>
                      </div>
                    )}

                    {!isLoadingMore && !hasMore && sortedProducts.length > 0 && (
                      <div className="mt-6 text-center text-xs font-medium text-zinc-400 dark:text-zinc-500">
                        {t.endOfResults}
                      </div>
                    )}

                    <div
                      ref={loadMoreRef}
                      className="h-10 w-full"
                      aria-hidden="true"
                    />
                  </>
                )}
              </>
            ) : activeTab === 'rewards' ? (
              <RewardsGiveawayView
                authToken={session.token}
                selectedCountry={effectiveCountry}
                onBrowseHome={() => setActiveTab('home')}
              />
            ) : activeTab === 'saved' ? (
              <SavedView
                savedItems={favorites}
                onOpenDetail={(p) => setDetailProduct(p)}
                onRemoveItem={handleToggleSave}
                onAddToCart={(p) => handleAddToCart(p, 0, 1)}
                onOrderItem={(p) =>
                  setCheckoutState({
                    product: p,
                    storeIndex: 0,
                    quantity: 1,
                    isCart: false,
                  })
                }
                onBrowseHome={() => setActiveTab('home')}
                t={t}
              />
            ) : activeTab === 'cart' ? (
              <CartView
                cartItems={cart}
                selectedCountry={effectiveCountry}
                onUpdateQuantity={handleUpdateCartQuantity}
                onSelectStore={handleSelectCartStore}
                onRemoveItem={handleRemoveCartItem}
                onCheckoutCart={() =>
                  setCheckoutState({
                    product: null,
                    storeIndex: 0,
                    quantity: 1,
                    isCart: true,
                  })
                }
                onBrowseHome={() => setActiveTab('home')}
                t={t}
              />
            ) : activeTab === 'orders' ? (
              <OrdersView
                orders={orders}
                onBrowseHome={() => setActiveTab('home')}
                t={t}
              />
            ) : (
              <SettingsView
                userEmail={session.email}
                countryCode={countryCode}
                language={language}
                onSelectLanguage={handleManualLanguageSelect}
                isDark={isDark}
                onToggleDark={() => setIsDark((prev) => !prev)}
                savedCount={favorites.length}
                ordersCount={orders.length}
                userProfile={userProfile}
                alertPreferences={alertPreferences}
                securityPreferences={securityPreferences}
                onSaveProfile={handleSaveProfile}
                onUpdateAlerts={handleUpdateAlerts}
                onToggleTwoFactor={handleToggleTwoFactor}
                onChangePassword={handleChangePassword}
                onClearSearchHistory={handleClearSearchHistory}
                onClearAppCache={handleClearAppCache}
                onGoToSaved={() => setActiveTab('saved')}
                onGoToOrders={() => setActiveTab('orders')}
                onLogout={handleLogout}
                onOpenAppReview={() => {
                  setAppReviewTrigger('manual');
                  setAppReviewOpen(true);
                }}
                onAppInstalled={handleAppInstalled}
                appRatingAvg={appRatingAvg}
                appRatingCount={appReviewsState.reviews.length}
                t={t}
              />
            )}
          </main>

          <Footer
            t={t}
            onOpenAppReview={() => {
              setAppReviewTrigger('manual');
              setAppReviewOpen(true);
            }}
            appRatingAvg={appRatingAvg}
            appRatingCount={appReviewsState.reviews.length}
          />

          {/* Sticky 5-Tab Bottom Navigation Bar */}
          <BottomNav
            activeTab={activeTab}
            onSelectTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            savedCount={favorites.length}
            cartCount={cartItemCount}
            ordersCount={orders.length}
            t={t}
          />

          {/* Product Detail Page with 7-Store Comparison & Customer Reviews */}
          <ProductDetailModal
            product={detailProduct}
            isSaved={detailProduct ? isProductSaved(detailProduct) : false}
            defaultReviewerName={userProfile.fullName || session.email.split('@')[0]}
            onClose={() => setDetailProduct(null)}
            onToggleSave={handleToggleSave}
            onAddToCart={handleAddToCart}
            onStartOrder={(p, storeIndex, quantity) =>
              setCheckoutState({
                product: p,
                storeIndex,
                quantity,
                isCart: false,
              })
            }
            onReviewsUpdated={() => setReviewVersion((v) => v + 1)}
            t={t}
          />

          {/* Express Checkout Modal */}
          <CheckoutModal
            product={checkoutState && !checkoutState.isCart ? checkoutState.product : null}
            initialStoreIndex={checkoutState?.storeIndex ?? 0}
            initialQuantity={checkoutState?.quantity ?? 1}
            cartItems={checkoutState?.isCart ? cart : undefined}
            selectedCountry={effectiveCountry}
            userProfile={userProfile}
            authToken={session.token}
            onClose={() => setCheckoutState(null)}
            onOrderConfirmed={(newOrder, updatedOrders) => {
              const nextOrders =
                updatedOrders.length > 1 ||
                (updatedOrders.length === 1 && orders.length === 0)
                  ? updatedOrders
                  : [newOrder, ...orders];
              setOrders(nextOrders);
              localSyncAccountData(session, { orders: nextOrders });
            }}
            onClearCart={handleClearCart}
            onViewOrders={() => setActiveTab('orders')}
          />

          {/* App Feedback & Rating Prompt Modal */}
          <AppReviewModal
            open={appReviewOpen}
            defaultAuthorName={userProfile.fullName || session.email.split('@')[0]}
            triggerReason={appReviewTrigger}
            onClose={(dismissedWithoutSubmitting) => {
              setAppReviewOpen(false);
              if (dismissedWithoutSubmitting && !appReviewsState.hasSubmitted) {
                setAppReviewsState(dismissAppReviewPrompt());
              }
            }}
            onReviewsStateChange={(next) => setAppReviewsState(next)}
          />
        </div>
      )}
    </>
  );
}
