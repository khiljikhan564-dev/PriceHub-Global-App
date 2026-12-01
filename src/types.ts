export type LanguageCode =
  | 'en'
  | 'ur'
  | 'ar'
  | 'hi'
  | 'es'
  | 'fr'
  | 'de'
  | 'zh'
  | 'tr'
  | 'pt';

export type CategoryId =
  | 'all'
  | 'electronics'
  | 'smartphones'
  | 'laptops'
  | 'fashion'
  | 'home'
  | 'watches'
  | 'sports';

export type AppTab = 'home' | 'rewards' | 'saved' | 'cart' | 'orders' | 'settings';

export type SortOption = 'lowest_price' | 'highest_rated';

export interface StoreMeta {
  name: string;
  domain: string;
  searchUrlTemplate: string;
  color: string;
  shortCode: string;
}

export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
  currency: string;
  currencySymbol: string;
  rateFromUSD: number;
  region:
    | 'south_asia'
    | 'north_america'
    | 'middle_east'
    | 'uk'
    | 'europe'
    | 'east_asia'
    | 'southeast_asia'
    | 'latin_america'
    | 'africa'
    | 'oceania';
  stores: StoreMeta[];
}

export interface StoreOffer {
  storeName: string;
  storeShortCode: string;
  storeColor: string;
  price: number;
  formattedPrice: string;
  url: string;
  delivery?: string;
  isEstimated?: boolean;
}

export interface ProductResult {
  id: string;
  title: string;
  brand: string;
  category: string;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  bestPrice: number;
  bestStore: string;
  formattedBestPrice: string;
  originalPrice?: number;
  formattedOriginalPrice?: string;
  discountPercent?: number;
  isFlashSale?: boolean;
  offers: StoreOffer[];
  isTrending?: boolean;
  listedAt?: string;
  freshnessTier?: 'new_minutes' | 'new_hours' | 'recent_days' | 'catalog';
  isNewListing?: boolean;
  badgeLabel?: string;
  sourceType?: 'rss' | 'tavily' | 'catalog';
}

export interface SearchResponse {
  query: string;
  countryCode: string;
  countryName: string;
  currency: string;
  page: number;
  hasMore: boolean;
  products: ProductResult[];
  fetchedAt: string;
  diagnostics?: {
    provider: string;
    status?: number;
    message?: string;
    cacheHit?: boolean;
    tavilyUsedToday?: number;
    tavilyDailyCap?: number;
  };
}

export type PaymentMethod =
  | 'cod'
  | 'pay_after_delivery'
  | 'card'
  | 'bank_transfer'
  | 'wallet';

export interface ShippingDetails {
  fullName: string;
  phoneCountryCode: string;
  phoneNumber: string;
  streetAddress: string;
  city: string;
  postalCode: string;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  productTitle: string;
  productImageUrl: string;
  storeName: string;
  unitPrice: number;
  formattedUnitPrice: string;
  quantity: number;
  subtotal: number;
  shippingFee: number;
  platformFee?: number;
  total: number;
  formattedSubtotal: string;
  formattedShipping: string;
  formattedPlatformFee?: string;
  formattedTotal: string;
  currency: string;
  shipping: ShippingDetails;
  paymentMethod: PaymentMethod;
  status: 'Confirmed';
}

export interface CartItem {
  id: string;
  product: ProductResult;
  storeIndex: number;
  quantity: number;
}

export interface UserProfile {
  fullName: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
  deliveryAddress: string;
  defaultCurrency: string;
}

export interface AlertPreferences {
  priceDropAlerts: boolean;
  globalDealNotifications: boolean;
  accountActivityAlerts: boolean;
}

export interface SecurityPreferences {
  twoFactorEnabled: boolean;
}

export interface RewardWinner {
  id: string;
  name: string;
  city: string;
  prizeTitle: string;
  status: 'Delivered';
  monthLabel: string;
}

export interface ReferralFriendEntry {
  id: string;
  label: string;
  joinedAt: string;
}

export interface RewardsState {
  tickets: number;
  totalFreeParticipants: number;
  nextDrawAt: string;
  currentMonthLabel: string;
  monthlyPrizeTitle: string;
  monthlyPrizeBasePkr: number;
  checkedInToday: boolean;
  sharesToday: number;
  maxDailyShares: number;
  submittedOrderIds: string[];
  recentWinners: RewardWinner[];
  referralCode: string;
  referralCount: number;
  referralTarget: number;
  referralFriends: ReferralFriendEntry[];
  referredByCode?: string;
  referralVoucherUnlocked: boolean;
  referralVoucherCode?: string;
  referralVoucherRedeemed: boolean;
  referralVoucherAmountPkr: number;
}
