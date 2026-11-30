import { formatLocalPrice } from '../data/countries';
import type { CountryInfo, PaymentMethod } from '../types';

export type StoreCategoryRule =
  | 'international_prepaid'
  | 'verified_partner'
  | 'local_cod';

export interface StorePaymentRuleInfo {
  category: StoreCategoryRule;
  allowedMethods: PaymentMethod[];
  defaultMethod: PaymentMethod;
  codAllowed: boolean;
  badgeLabel: string;
  ruleNotice: string;
}

const INTERNATIONAL_WHOLESALE_PATTERNS = [
  'amazon',
  'alibaba',
  'aliexpress',
  'walmart',
  'ebay',
  'target',
  'best buy',
  'bestbuy',
  'rakuten',
  'jd.com',
  'taobao',
  'argos',
  'currys',
  'john lewis',
  'mediamarkt',
  'otto',
  'fnac',
  'cdiscount',
  'jb hi-fi',
  'newegg',
  'temu',
  'shein',
];

const VERIFIED_PARTNER_PATTERNS = [
  'sharaf dg',
  'carrefour',
  'jarir',
  'extra',
  'croma',
  'reliance digital',
  'trendyol',
  'hepsiburada',
  'coolblue',
  'el corte',
  'allegro',
  'takealot',
  'mega.pk',
];

const LOCAL_COD_PATTERNS = [
  'daraz',
  'priceoye',
  'telemart',
  'noon',
  'flipkart',
  'shopee',
  'lazada',
  'jumia',
  'coupang',
  'mercado libre',
];

export function classifySingleStore(storeName: string): StoreCategoryRule {
  const lower = (storeName || '').toLowerCase();
  if (INTERNATIONAL_WHOLESALE_PATTERNS.some((p) => lower.includes(p))) {
    return 'international_prepaid';
  }
  if (VERIFIED_PARTNER_PATTERNS.some((p) => lower.includes(p))) {
    return 'verified_partner';
  }
  if (LOCAL_COD_PATTERNS.some((p) => lower.includes(p))) {
    return 'local_cod';
  }
  return 'local_cod';
}

export function getPaymentRuleForStores(
  storeNames: string[]
): StorePaymentRuleInfo {
  const normalized = storeNames.filter(Boolean);
  const categories = normalized.map(classifySingleStore);

  if (categories.includes('international_prepaid')) {
    return {
      category: 'international_prepaid',
      allowedMethods: ['card', 'bank_transfer', 'wallet'],
      defaultMethod: 'card',
      codAllowed: false,
      badgeLabel: 'Prepaid / Advance Payment Only',
      ruleNotice:
        'International & wholesale orders require advance payment before dispatch. Cash on Delivery is hidden for this store.',
    };
  }

  if (categories.includes('verified_partner')) {
    return {
      category: 'verified_partner',
      allowedMethods: [
        'pay_after_delivery',
        'cod',
        'card',
        'bank_transfer',
        'wallet',
      ],
      defaultMethod: 'pay_after_delivery',
      codAllowed: true,
      badgeLabel: 'Verified Partner · Pay After Inspection',
      ruleNotice:
        'Verified Partner Store: Supports Pay After Delivery / Inspection, Cash on Delivery, or instant prepaid options.',
    };
  }

  return {
    category: 'local_cod',
    allowedMethods: ['cod', 'bank_transfer', 'wallet', 'card'],
    defaultMethod: 'cod',
    codAllowed: true,
    badgeLabel: 'Local Store · COD Primary',
    ruleNotice:
      'Local Store Delivery: Cash on Delivery (COD) is available as the primary option alongside Bank Transfer and Mobile Wallet.',
  };
}

// Flat 10 PKR equivalent Platform Service Fee
const PKR_USD_RATE = 278.5;

export function calculatePlatformFee(country: CountryInfo): number {
  if (country.currency === 'PKR') {
    return 10;
  }
  const usdEquivalent = 10 / PKR_USD_RATE;
  return Math.max(0.01, Math.round(usdEquivalent * country.rateFromUSD * 100) / 100);
}

export function formatPlatformFee(country: CountryInfo): {
  amount: number;
  formatted: string;
} {
  const amount = calculatePlatformFee(country);
  return {
    amount,
    formatted: formatLocalPrice(
      amount,
      country.currency,
      country.currencySymbol
    ),
  };
}
