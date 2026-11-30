import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  COUNTRIES,
  formatLocalPrice,
  getCountryByCode,
} from './src/data/countries.js';
import {
  scoreStrictSearchMatch,
  strictMatchesSearchQuery,
} from './src/utils/strictSearchMatch.js';
import type {
  CartItem,
  CategoryId,
  OrderRecord,
  PaymentMethod,
  ProductResult,
  RewardWinner,
  SearchResponse,
  StoreOffer,
} from './src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SERPER_SHOPPING_URL = 'https://google.serper.dev/shopping';
const VALID_COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));
const SECRET_STORE_PATH = path.join(os.tmpdir(), 'pricehub-global-secret.key');
const USERS_STORE_PATH = path.join(os.tmpdir(), 'pricehub-global-users.json');

function resolvePersistentSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  try {
    if (fs.existsSync(SECRET_STORE_PATH)) {
      const saved = fs.readFileSync(SECRET_STORE_PATH, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_STORE_PATH, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolvePersistentSessionSecret();
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 365; // 365 days persistent session
const SESSION_COOKIE_NAME = 'pricehub_session';

interface UserProfileStore {
  fullName: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
  deliveryAddress: string;
  defaultCurrency: string;
}

interface AlertPrefsStore {
  priceDropAlerts: boolean;
  globalDealNotifications: boolean;
  accountActivityAlerts: boolean;
}

interface SecurityPrefsStore {
  twoFactorEnabled: boolean;
}

interface UserRewardsProgress {
  currentMonthKey: string;
  tickets: number;
  lastCheckInDate: string;
  lastShareDate: string;
  sharesToday: number;
  submittedOrderIds: string[];
}

interface ReferralFriendEntry {
  id: string;
  label: string;
  joinedAt: string;
}

interface UserReferralProgress {
  referralCode: string;
  referredByCode?: string;
  referralCount: number;
  referralFriends: ReferralFriendEntry[];
  referralVoucherUnlocked: boolean;
  referralVoucherCode?: string;
  referralVoucherRedeemed: boolean;
}

interface StoredUser {
  accountId?: string;
  email: string;
  salt: string;
  derivedHash: string;
  createdAt: string;
  profile?: UserProfileStore;
  alerts?: AlertPrefsStore;
  security?: SecurityPrefsStore;
  searchHistory?: string[];
  favorites?: ProductResult[];
  orders?: OrderRecord[];
  cart?: CartItem[];
  rewards?: UserRewardsProgress;
  referral?: UserReferralProgress;
}

interface OtpChallenge {
  e164: string;
  dialCode: string;
  localNumber: string;
  salt: string;
  otpHmac: string;
  expiresAt: number;
  attempts: number;
}

const otpStore = new Map<string, OtpChallenge>();

const CURRENCY_LOOKUP = new Map<
  string,
  { currency: string; symbol: string; rateFromUSD: number }
>();
for (const c of COUNTRIES) {
  if (!CURRENCY_LOOKUP.has(c.currency)) {
    CURRENCY_LOOKUP.set(c.currency, {
      currency: c.currency,
      symbol: c.currencySymbol,
      rateFromUSD: c.rateFromUSD,
    });
  }
}

const userStore = new Map<string, StoredUser>();
try {
  if (fs.existsSync(USERS_STORE_PATH)) {
    const raw = fs.readFileSync(USERS_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredUser[];
    if (Array.isArray(parsed)) {
      for (const u of parsed) {
        const key = u?.accountId || u?.email;
        if (key) {
          userStore.set(key, {
            ...u,
            accountId: key,
            favorites: Array.isArray(u.favorites) ? u.favorites : [],
            orders: Array.isArray(u.orders) ? u.orders : [],
            cart: Array.isArray(u.cart) ? u.cart : [],
            searchHistory: Array.isArray(u.searchHistory) ? u.searchHistory : [],
          });
        }
      }
    }
  }
} catch {
  // Ignore corrupted temp store
}

function persistUsers(): void {
  try {
    fs.writeFileSync(
      USERS_STORE_PATH,
      JSON.stringify(Array.from(userStore.values())),
      'utf8'
    );
  } catch {
    // Non-fatal if temp FS is read-only
  }
}

function sanitizePlainText(raw: unknown, maxLen = 220): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const PRIVATE_OR_LOOPBACK_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1)$/i;

function sanitizeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    if (!parsed.hostname || PRIVATE_OR_LOOPBACK_HOST_REGEX.test(parsed.hostname)) {
      return '';
    }
    if (/^(play\.google\.com|apps\.apple\.com)$/i.test(parsed.hostname)) {
      return '';
    }
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return '';
  }
}

function stripPrototypePollution(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripPrototypePollution(item, depth + 1));
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
      continue;
    }
    clean[k] = stripPrototypePollution(v, depth + 1);
  }
  return clean;
}

function sanitizeStoredOffers(rawOffers: unknown): StoreOffer[] {
  if (!Array.isArray(rawOffers)) return [];
  return rawOffers.slice(0, 6).map((o) => {
    const offer = (o && typeof o === 'object' ? o : {}) as Partial<StoreOffer>;
    const numericPrice =
      typeof offer.price === 'number' && Number.isFinite(offer.price) && offer.price >= 0
        ? offer.price
        : 0;
    const rawColor =
      typeof offer.storeColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(offer.storeColor.trim())
        ? offer.storeColor.trim()
        : '#DC2626';
    return {
      storeName: sanitizePlainText(offer.storeName, 80) || 'Verified Store',
      storeShortCode: sanitizePlainText(offer.storeShortCode, 6) || 'ST',
      storeColor: rawColor,
      price: numericPrice,
      formattedPrice: sanitizePlainText(offer.formattedPrice, 40),
      url: sanitizeHttpsUrl(offer.url),
      delivery: offer.delivery ? sanitizePlainText(offer.delivery, 80) : undefined,
      isEstimated:
        typeof offer.isEstimated === 'boolean' ? offer.isEstimated : undefined,
    };
  });
}

const REFERRAL_TARGET = 5;
const REFERRAL_VOUCHER_BASE_PKR = 100;

function maskFriendLabel(user: StoredUser): string {
  const name = user.profile?.fullName?.trim();
  if (name && name.length >= 2) {
    return `${name.slice(0, 2)}***`;
  }
  const emailOrPhone = (user.profile?.email || user.email || '').trim();
  if (emailOrPhone.includes('@')) {
    const [local, dom] = emailOrPhone.split('@');
    return `${local.slice(0, 2)}***@${dom || 'mail'}`;
  }
  if (emailOrPhone.length >= 4) {
    return `***${emailOrPhone.slice(-4)}`;
  }
  return 'Verified Friend';
}

function ensureUserReferral(user: StoredUser): UserReferralProgress {
  const existing = user.referral;
  if (existing && /^PHG-[A-Z0-9]{6,10}$/.test(existing.referralCode)) {
    return {
      referralCode: existing.referralCode,
      referredByCode: existing.referredByCode,
      referralCount:
        typeof existing.referralCount === 'number' && existing.referralCount >= 0
          ? existing.referralCount
          : 0,
      referralFriends: Array.isArray(existing.referralFriends)
        ? existing.referralFriends
        : [],
      referralVoucherUnlocked: Boolean(existing.referralVoucherUnlocked),
      referralVoucherCode: existing.referralVoucherCode,
      referralVoucherRedeemed: Boolean(existing.referralVoucherRedeemed),
    };
  }

  const key = user.accountId || user.email || crypto.randomBytes(8).toString('hex');
  const digest = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`ref:${key}`)
    .digest('hex')
    .toUpperCase();
  const generatedCode = `PHG-${digest.slice(0, 6)}`;
  const initialized: UserReferralProgress = {
    referralCode: generatedCode,
    referredByCode: existing?.referredByCode,
    referralCount:
      typeof existing?.referralCount === 'number' && existing.referralCount >= 0
        ? existing.referralCount
        : 0,
    referralFriends: Array.isArray(existing?.referralFriends)
      ? existing.referralFriends
      : [],
    referralVoucherUnlocked: Boolean(existing?.referralVoucherUnlocked),
    referralVoucherCode: existing?.referralVoucherCode,
    referralVoucherRedeemed: Boolean(existing?.referralVoucherRedeemed),
  };
  user.referral = initialized;
  return initialized;
}

function findUserByReferralCode(code: string): StoredUser | undefined {
  const normalized = code.trim().toUpperCase();
  if (!/^PHG-[A-Z0-9]{4,12}$/.test(normalized)) return undefined;
  for (const candidate of userStore.values()) {
    const ref = ensureUserReferral(candidate);
    if (ref.referralCode === normalized) {
      return candidate;
    }
  }
  return undefined;
}

function applyReferralForUser(
  newUser: StoredUser,
  rawCode: unknown
): { ok: boolean; error?: string; inviterCode?: string } {
  const cleanCode = sanitizePlainText(rawCode, 24).toUpperCase();
  if (!cleanCode) {
    return { ok: false, error: 'Please enter a valid referral code.' };
  }
  const newRef = ensureUserReferral(newUser);
  if (newRef.referredByCode) {
    return { ok: false, error: 'A referral code has already been applied to your account.' };
  }
  if (cleanCode === newRef.referralCode) {
    return { ok: false, error: 'You cannot use your own referral code.' };
  }
  const inviter = findUserByReferralCode(cleanCode);
  if (!inviter) {
    return { ok: false, error: 'Referral code not found. Please check and try again.' };
  }
  const inviterRef = ensureUserReferral(inviter);
  const friendKey = newUser.accountId || newUser.email;
  const alreadyCounted = inviterRef.referralFriends.some((f) => f.id === friendKey);
  if (alreadyCounted) {
    return { ok: false, error: 'This referral has already been credited.' };
  }

  newRef.referredByCode = inviterRef.referralCode;
  newUser.referral = newRef;

  inviterRef.referralCount += 1;
  inviterRef.referralFriends = [
    {
      id: friendKey,
      label: maskFriendLabel(newUser),
      joinedAt: new Date().toISOString(),
    },
    ...inviterRef.referralFriends,
  ].slice(0, 50);

  if (inviterRef.referralCount >= REFERRAL_TARGET && !inviterRef.referralVoucherUnlocked) {
    inviterRef.referralVoucherUnlocked = true;
    inviterRef.referralVoucherCode = `PHG100-${inviterRef.referralCode.replace('PHG-', '')}`;
  }
  inviter.referral = inviterRef;
  persistUsers();
  return { ok: true, inviterCode: inviterRef.referralCode };
}

function getDefaultUserProfile(
  user: StoredUser,
  fallbackCurrency = 'USD'
): UserProfileStore {
  return {
    fullName: user.profile?.fullName ?? '',
    email:
      user.profile?.email ??
      (user.email.startsWith('phone:') ? '' : user.email),
    phoneCountryCode: user.profile?.phoneCountryCode ?? '+1',
    phoneNumber: user.profile?.phoneNumber ?? '',
    deliveryAddress: user.profile?.deliveryAddress ?? '',
    defaultCurrency: user.profile?.defaultCurrency ?? fallbackCurrency,
  };
}

function getDefaultAlerts(user: StoredUser): AlertPrefsStore {
  return {
    priceDropAlerts: user.alerts?.priceDropAlerts ?? true,
    globalDealNotifications: user.alerts?.globalDealNotifications ?? true,
    accountActivityAlerts: user.alerts?.accountActivityAlerts ?? true,
  };
}

function getDefaultSecurity(user: StoredUser): SecurityPrefsStore {
  return {
    twoFactorEnabled: user.security?.twoFactorEnabled ?? false,
  };
}

function createSignedToken(accountId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email: accountId, exp: Date.now() + SESSION_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token: string): { email: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { email?: string; exp?: number };
    if (!decoded.email || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return { email: decoded.email };
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function extractSessionFromRequest(
  req: Request
): { email: string; token: string } | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    const verified = verifySignedToken(bearer);
    if (verified) return { email: verified.email, token: bearer };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const verified = verifySignedToken(cookieToken);
    if (verified) return { email: verified.email, token: cookieToken };
  }
  return null;
}

function findUserForAccount(accountId: string): StoredUser | undefined {
  const direct = userStore.get(accountId);
  if (direct) return direct;
  for (const u of userStore.values()) {
    if (u.profile?.email && u.profile.email.toLowerCase() === accountId.toLowerCase()) {
      return u;
    }
  }
  return undefined;
}

function createRateLimiter(maxHits: number, windowMs: number) {
  const hitsByIp = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      String(req.headers['x-forwarded-for'] ?? '')
        .split(',')[0]
        .trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();
    const recent = (hitsByIp.get(ip) ?? []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxHits) {
      const retryAfter = Math.max(
        1,
        Math.ceil((windowMs - (now - recent[0])) / 1000)
      );
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfter}s and try again.`,
      });
      return;
    }
    recent.push(now);
    hitsByIp.set(ip, recent);
    next();
  };
}

interface SerperShoppingItem {
  title?: string;
  source?: string;
  link?: string;
  price?: string;
  imageUrl?: string;
  rating?: number;
  ratingCount?: number;
  productId?: string;
  delivery?: string;
  position?: number;
}

interface SerperResponse {
  shopping?: SerperShoppingItem[];
}

// Mixed rotating query batches covering smartphones, laptops, smartwatches,
// headphones, shoes, home gadgets, and fashion so the home feed is rich and unlimited.
const MIXED_HOME_BATCHES: string[][] = [
  // Page 1: Trending flash-sale deals & budget-friendly/affordable items first alongside popular essentials
  [
    'wireless earbuds flash sale deal',
    'smartwatch budget sale deal',
    'Xiaomi Redmi smartphone deal',
    'USB-C fast charger power bank deal',
    'Nike running shoes sale',
  ],
  // Page 2: Samsung, HP laptop, earbuds, fashion jacket/watch
  [
    'Samsung Galaxy S24',
    'HP Pavilion laptop',
    'AirPods Pro wireless earbuds',
    'Adidas Ultraboost sneakers',
    'Nespresso coffee machine',
  ],
  // Page 3: Pixel/Xiaomi, Dell laptop, smartwatch, fashion & home
  [
    'Google Pixel smartphone',
    'Dell XPS laptop',
    'Samsung Galaxy Watch',
    'Casio G-Shock watch',
    'Dyson vacuum cleaner',
  ],
  // Page 4: Lenovo, Sony headphones, shoes, fashion, home gadgets
  [
    'Lenovo ThinkPad laptop',
    'Sony WH-1000XM5 headphones',
    'New Balance sneakers',
    'Ray-Ban sunglasses',
    'Xiaomi smart home gadget',
  ],
  // Page 5: Tablets, gaming, fashion bags, kitchen appliances
  [
    'Apple iPad tablet',
    'Asus ROG gaming laptop',
    'JBL bluetooth speaker',
    'North Face backpack',
    'KitchenAid blender',
  ],
  // Page 6: Additional popular global items
  [
    'Xiaomi Redmi Note smartphone',
    'Logitech wireless mouse keyboard',
    'Garmin fitness smartwatch',
    'Puma running shoes',
    'smart LED projector',
  ],
];

const CATEGORY_QUERY_POOLS: Record<Exclude<CategoryId, 'all'>, string[]> = {
  smartphones: [
    'iPhone 15',
    'Samsung Galaxy S24',
    'Google Pixel 8',
    'Xiaomi Redmi Note 13',
    'OnePlus 12 smartphone',
    'Samsung Galaxy A55',
  ],
  laptops: [
    'MacBook Air M2',
    'HP Pavilion laptop',
    'Dell XPS laptop',
    'Lenovo IdeaPad laptop',
    'Asus VivoBook laptop',
    'Acer Nitro gaming laptop',
  ],
  electronics: [
    'Sony WH-1000XM5 headphones',
    'Apple Watch Series 9',
    'AirPods Pro',
    'Samsung Galaxy Watch',
    'JBL wireless headphones',
    'Apple iPad Air',
  ],
  fashion: [
    'Nike Air Max sneakers',
    'Adidas running shoes',
    'Casio G-Shock watch',
    'Ray-Ban sunglasses',
    'New Balance 574 shoes',
    'North Face jacket',
  ],
  home: [
    'Philips air fryer',
    'Nespresso espresso machine',
    'Dyson cordless vacuum',
    'Xiaomi robot vacuum',
    'Ninja kitchen blender',
    'smart air purifier',
  ],
  watches: [
    'Apple Watch Series 9',
    'Casio G-Shock watch',
    'Samsung Galaxy Watch 6',
    'Seiko automatic watch',
    'Garmin Forerunner smartwatch',
    'Tissot chronograph watch',
  ],
  sports: [
    'Nike running shoes',
    'Adidas football',
    'dumbbells home gym set',
    'Yonex badminton racket',
    'Garmin fitness tracker',
    'yoga mat gym bag',
  ],
};

function isPrivateIp(ip: string): boolean {
  return (
    !ip ||
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    ip.startsWith('172.16.') ||
    ip.startsWith('::ffff:127.') ||
    ip === 'localhost'
  );
}

function parsePriceNumber(priceStr: string | undefined): number {
  if (!priceStr) return 0;
  const cleaned = priceStr.replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  let normalized = cleaned;
  if (lastComma > lastDot && cleaned.length - lastComma <= 3) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = cleaned.replace(/,/g, '');
  }

  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? num : 0;
}

const NOISE_WORDS = new Set([
  'new',
  'brand',
  'boxed',
  'sealed',
  'factory',
  'unlocked',
  'official',
  'original',
  'warranty',
  'free',
  'shipping',
  'edition',
  'global',
  'version',
  'any',
  'carrier',
  'with',
  'for',
  'the',
  'and',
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
]);

function extractModelTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !NOISE_WORDS.has(tok));
}

function tokenOverlapMetrics(
  a: string[],
  b: string[]
): { jaccard: number; containment: number; shared: number } {
  if (a.length === 0 || b.length === 0) {
    return { jaccard: 0, containment: 0, shared: 0 };
  }
  const setA = new Set(a.slice(0, 7));
  const setB = new Set(b.slice(0, 7));
  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  const minSize = Math.min(setA.size, setB.size);
  return {
    jaccard: union === 0 ? 0 : intersection / union,
    containment: minSize === 0 ? 0 : intersection / minSize,
    shared: intersection,
  };
}

function tokenOverlapScore(a: string[], b: string[]): number {
  return tokenOverlapMetrics(a, b).jaccard;
}

function deriveStoreStyle(
  sourceName: string,
  countryCode: string
): { shortCode: string; color: string } {
  const country = getCountryByCode(countryCode);
  const lower = sourceName.toLowerCase();
  const matched = country.stores.find(
    (s) =>
      lower.includes(s.name.toLowerCase()) ||
      s.name.toLowerCase().includes(lower) ||
      lower.includes(s.domain.split('.')[0])
  );
  if (matched) {
    return { shortCode: matched.shortCode, color: matched.color };
  }

  const clean = sourceName.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const shortCode =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (clean.slice(0, 2).toUpperCase() || 'ST');

  const palette = [
    '#059669',
    '#0284C7',
    '#7C3AED',
    '#D97706',
    '#DC2626',
    '#0F766E',
    '#2563EB',
  ];
  let hash = 0;
  for (let i = 0; i < sourceName.length; i++) {
    hash = (hash * 31 + sourceName.charCodeAt(i)) >>> 0;
  }
  return {
    shortCode,
    color: palette[hash % palette.length],
  };
}

function groupSerperShoppingItems(params: {
  items: SerperShoppingItem[];
  countryCode: string;
  gl: string;
  convertUsdToLocal: boolean;
  page: number;
  batchIndex?: number;
  maxGroups?: number;
  maxOffers?: number;
  omitDelivery?: boolean;
}): ProductResult[] {
  const {
    items,
    countryCode,
    gl,
    convertUsdToLocal,
    page,
    batchIndex = 0,
    maxGroups = 16,
    maxOffers = 6,
    omitDelivery = false,
  } = params;

  const country = getCountryByCode(countryCode);
  interface MutableGroup {
    id: string;
    title: string;
    tokens: string[];
    productIds: Set<string>;
    imageUrl: string;
    rating: number;
    reviewCount: number;
    offers: StoreOffer[];
  }

  const groups: MutableGroup[] = [];
  const usedGroupIds = new Set<string>();

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const title = sanitizePlainText(item.title, 200);
    const source = sanitizePlainText(item.source, 80);
    const priceText = sanitizePlainText(item.price, 40);
    const imageUrl = sanitizeHttpsUrl(item.imageUrl);
    if (!title || !source || !priceText || !imageUrl) continue;

    if (/\/mo\b|per\s*month|\/wk\b/i.test(priceText)) continue;

    const rawNumericPrice = parsePriceNumber(priceText);
    if (rawNumericPrice <= 0) continue;

    const shouldConvert =
      convertUsdToLocal &&
      country.currency !== 'USD' &&
      priceText.includes('$');
    const numericPrice = shouldConvert
      ? rawNumericPrice * country.rateFromUSD
      : rawNumericPrice;
    const displayPrice = shouldConvert
      ? formatLocalPrice(
          numericPrice,
          country.currency,
          country.currencySymbol
        )
      : priceText;

    const tokens = extractModelTokens(title);
    const productId = (item.productId ?? '').trim();
    const style = deriveStoreStyle(source, countryCode);

    const googleShopFallback = `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(`${title} ${source}`)}&gl=${encodeURIComponent(gl)}`;
    const matchedStoreForLink = country.stores.find((st) => {
      const sLower = st.name.toLowerCase();
      const oLower = source.toLowerCase();
      const domBase = st.domain.split('.')[0].toLowerCase();
      return (
        oLower === sLower ||
        oLower.includes(sLower) ||
        sLower.includes(oLower) ||
        (domBase.length >= 3 && oLower.includes(domBase))
      );
    });
    const conciseTitle = title
      .replace(/[()[\]|/\\,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 6)
      .join(' ');
    const storeFallbackUrl = matchedStoreForLink
      ? matchedStoreForLink.searchUrlTemplate.replace(
          '{q}',
          encodeURIComponent(conciseTitle || title)
        )
      : googleShopFallback;

    let directLink = storeFallbackUrl;
    if (item.link) {
      const trimmedLink = item.link.trim();
      if (/^https?:\/\//i.test(trimmedLink) && !/play\.google\.com|apps\.apple\.com/i.test(trimmedLink)) {
        directLink = trimmedLink.replace(/^http:\/\//i, 'https://');
      }
    }

    const offer: StoreOffer = {
      storeName: source,
      storeShortCode: style.shortCode,
      storeColor: style.color,
      price: numericPrice,
      formattedPrice: displayPrice,
      url: directLink,
      delivery: omitDelivery
        ? undefined
        : sanitizePlainText(item.delivery, 60) || undefined,
      isEstimated: false,
    };

    let targetGroup: MutableGroup | undefined;
    for (const grp of groups) {
      if (productId && grp.productIds.has(productId)) {
        targetGroup = grp;
        break;
      }
      const grpMinPrice = grp.offers[0]?.price || numericPrice;
      const priceRatio =
        grpMinPrice > 0 && numericPrice > 0
          ? Math.max(grpMinPrice, numericPrice) / Math.min(grpMinPrice, numericPrice)
          : 1;
      if (priceRatio > 2.3) continue;

      const metrics = tokenOverlapMetrics(tokens, grp.tokens);
      if (
        metrics.jaccard >= 0.42 ||
        (metrics.shared >= 2 && metrics.containment >= 0.65)
      ) {
        targetGroup = grp;
        break;
      }
    }

    if (!targetGroup) {
      const baseId = `${countryCode}-p${page}-b${batchIndex}-${productId || idx}-${tokens.slice(0, 3).join('-') || 'item'}`;
      let uniqueId = baseId;
      let suffix = 1;
      while (usedGroupIds.has(uniqueId)) {
        uniqueId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedGroupIds.add(uniqueId);
      groups.push({
        id: uniqueId,
        title,
        tokens,
        productIds: new Set(productId ? [productId] : []),
        imageUrl,
        rating:
          typeof item.rating === 'number' && Number.isFinite(item.rating)
            ? Math.min(5, Math.max(1, item.rating))
            : 4.6,
        reviewCount:
          typeof item.ratingCount === 'number' && item.ratingCount > 0
            ? item.ratingCount
            : 0,
        offers: [offer],
      });
    } else {
      if (productId) targetGroup.productIds.add(productId);

      if (
        title.length >= 12 &&
        title.length < targetGroup.title.length &&
        !/99%|used|broken/i.test(title)
      ) {
        targetGroup.title = title;
      }

      if (
        typeof item.rating === 'number' &&
        item.rating > targetGroup.rating
      ) {
        targetGroup.rating = Math.min(5, item.rating);
      }
      if (
        typeof item.ratingCount === 'number' &&
        item.ratingCount > targetGroup.reviewCount
      ) {
        targetGroup.reviewCount = item.ratingCount;
      }

      const exists = targetGroup.offers.some(
        (o) =>
          o.storeName.toLowerCase() === offer.storeName.toLowerCase() &&
          Math.abs(o.price - offer.price) < 0.01
      );
      if (!exists) {
        targetGroup.offers.push(offer);
      }
    }
  }

  function hashSeed(input: string): number {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function conciseQueryForStore(fullTitle: string): string {
    const cleaned = fullTitle
      .replace(/[()[\]|/\\,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.split(' ').slice(0, 6).join(' ') || fullTitle;
  }

  function storeMatchesOffer(storeName: string, offerName: string, domain: string): boolean {
    const sLower = storeName.toLowerCase();
    const oLower = offerName.toLowerCase();
    const domBase = domain.split('.')[0].toLowerCase();
    return (
      oLower === sLower ||
      oLower.includes(sLower) ||
      sLower.includes(oLower) ||
      (domBase.length >= 3 && oLower.includes(domBase))
    );
  }

  return groups
    .map((grp): ProductResult => {
      grp.offers.sort((a, b) => a.price - b.price);
      const bestLive = grp.offers[0];

      // Keep all distinct real live stores/sellers so users can compare prices across sellers & platforms
      const distinctLive: StoreOffer[] = [];
      const seenStoreNames = new Set<string>();
      for (const liveOffer of grp.offers) {
        const storeKey = liveOffer.storeName.toLowerCase().trim();
        if (seenStoreNames.has(storeKey)) continue;
        seenStoreNames.add(storeKey);
        distinctLive.push(liveOffer);
        if (distinctLive.length >= maxOffers) break;
      }

      const finalOffers = distinctLive.slice(0, maxOffers);
      const best = finalOffers[0];
      const brand = grp.title.split(/\s+/)[0] || 'Featured';

      return {
        id: grp.id,
        title: grp.title,
        brand,
        category: 'shopping',
        rating: Math.round(grp.rating * 10) / 10,
        reviewCount: grp.reviewCount,
        imageUrl: grp.imageUrl,
        bestPrice: best.price,
        bestStore: best.storeName,
        formattedBestPrice: best.formattedPrice,
        offers: finalOffers,
      };
    })
    .slice(0, maxGroups);
}

const TRENDING_VIRAL_TITLE_REGEX =
  /\b(trending|viral|best\s*seller|bestseller|hot|popular|flash|limited|pro\s*max|ultra|iphone\s*1[56]|galaxy\s*s2[45]|macbook|airpods|ps5|playstation|dyson|stanley|air\s*fryer|smartwatch|rolex|nintendo)\b/i;

function isTrendingSingleStoreProduct(
  product: ProductResult,
  originalIdx: number
): boolean {
  if (product.reviewCount >= 25) return true;
  if (product.reviewCount >= 8 && product.rating >= 4.5) return true;
  if (product.rating >= 4.6 && TRENDING_VIRAL_TITLE_REGEX.test(product.title)) {
    return true;
  }
  if (originalIdx < 3 && product.rating >= 4.6 && product.reviewCount >= 1) {
    return true;
  }
  return false;
}

function rankAndFilterComparisonFeed(
  products: ProductResult[],
  isStrictSearch = false
): ProductResult[] {
  const multiStore: ProductResult[] = [];
  const trendingSingle: ProductResult[] = [];
  const fallbackSingle: ProductResult[] = [];

  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    if (p.offers.length >= 2) {
      multiStore.push(p);
    } else if (isTrendingSingleStoreProduct(p, i)) {
      trendingSingle.push({ ...p, isTrending: true });
    } else if (isStrictSearch) {
      fallbackSingle.push(p);
    }
  }

  // Sort multi-store products by number of available comparison stores & customer rating
  multiStore.sort((a, b) => {
    if (b.offers.length !== a.offers.length) {
      return b.offers.length - a.offers.length;
    }
    return b.rating - a.rating;
  });

  // Cap single-store trending products so Multi-Store Price Comparisons remain the vast majority
  const maxTrendingSingle =
    multiStore.length > 0
      ? Math.max(2, Math.ceil(multiStore.length * 0.35))
      : trendingSingle.length;
  const limitedTrendingSingle = trendingSingle.slice(0, maxTrendingSingle);

  const combined = [...multiStore, ...limitedTrendingSingle];
  if (combined.length > 0) {
    return combined;
  }
  return isStrictSearch ? fallbackSingle : [];
}

const SERPER_CACHE_FRESH_MS = 3 * 60 * 1000;
const SERPER_CACHE_MAX_ENTRIES = 160;
const serperShoppingCache = new Map<
  string,
  { items: SerperShoppingItem[]; usedUsdPricing?: boolean; cachedAt: number }
>();

const PKR_PER_USD = 278.5;

async function fetchDarazLiveItems(params: {
  q: string;
  page?: number;
  num?: number;
  asUsd: boolean;
}): Promise<SerperShoppingItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const pageNum = Math.max(1, params.page ?? 1);
    const url = `https://www.daraz.pk/catalog/?ajax=true&q=${encodeURIComponent(params.q)}&page=${pageNum}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      mods?: {
        listItems?: Array<{
          name?: string;
          price?: string | number;
          priceShow?: string;
          image?: string;
          itemUrl?: string;
          ratingScore?: string | number;
          review?: string | number;
          sellerName?: string;
          nid?: string | number;
        }>;
      };
    };
    const rawItems = Array.isArray(json?.mods?.listItems)
      ? json.mods!.listItems!
      : [];
    const limit = Math.min(rawItems.length, params.num ?? 20);
    const mapped: SerperShoppingItem[] = [];

    for (let i = 0; i < limit; i++) {
      const it = rawItems[i];
      const title = sanitizePlainText(it.name, 200);
      const pkrNum = parsePriceNumber(String(it.price ?? it.priceShow ?? ''));
      const rawUrl = String(it.itemUrl ?? '').trim();
      const fullLink = rawUrl.startsWith('//')
        ? `https:${rawUrl}`
        : rawUrl.startsWith('/')
          ? `https://www.daraz.pk${rawUrl}`
          : rawUrl;
      const imageUrl = sanitizeHttpsUrl(
        String(it.image ?? '').startsWith('//')
          ? `https:${it.image}`
          : it.image
      );
      if (!title || pkrNum <= 0 || !imageUrl) continue;

      const priceStr = params.asUsd
        ? `$${Math.max(0.5, pkrNum / PKR_PER_USD).toFixed(2)}`
        : `Rs ${Math.round(pkrNum).toLocaleString('en-US')}`;

      const ratingNum = Number.parseFloat(String(it.ratingScore ?? ''));
      const reviewNum = Number.parseInt(String(it.review ?? ''), 10);

      mapped.push({
        title,
        source: it.sellerName
          ? `Daraz (${sanitizePlainText(it.sellerName, 36)})`
          : 'Daraz',
        link: sanitizeHttpsUrl(fullLink),
        price: priceStr,
        imageUrl,
        rating:
          Number.isFinite(ratingNum) && ratingNum > 0
            ? Math.min(5, ratingNum)
            : 4.5,
        ratingCount:
          Number.isFinite(reviewNum) && reviewNum > 0 ? reviewNum : undefined,
        productId: it.nid ? `daraz-${String(it.nid)}` : undefined,
      });
    }
    return mapped;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPriceOyeLiveItems(params: {
  q: string;
  num?: number;
  asUsd: boolean;
}): Promise<SerperShoppingItem[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const url = `https://priceoye.pk/search?q=${encodeURIComponent(params.q)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const html = await res.text();
    const boxes = html.split('<div class="productBox').slice(1, (params.num ?? 12) + 1);
    const mapped: SerperShoppingItem[] = [];

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const href = box.match(/href="(https:\/\/priceoye\.pk\/[^"]+)"/)?.[1];
      const titleRaw =
        box.match(/data-vars-value="([^"]+)"/)?.[1] ||
        box.match(/class="p-title[^"]*"[^>]*>\s*([^<]+)/)?.[1];
      const title = sanitizePlainText(titleRaw, 200);
      const img = sanitizeHttpsUrl(
        box.match(/<img[^>]+src="(https:\/\/images\.priceoye\.pk\/[^"]+)"/)?.[1]
      );
      const priceMatch = box.match(/price-box[\s\S]{0,120}?Rs<\/sup>\s*([\d,]+)/i)?.[1];
      const pkrNum = parsePriceNumber(priceMatch);
      if (!title || !img || pkrNum <= 0) continue;

      const priceStr = params.asUsd
        ? `$${Math.max(0.5, pkrNum / PKR_PER_USD).toFixed(2)}`
        : `Rs ${Math.round(pkrNum).toLocaleString('en-US')}`;

      mapped.push({
        title,
        source: 'PriceOye',
        link: sanitizeHttpsUrl(href),
        price: priceStr,
        imageUrl: img,
        rating: 4.7,
      });
    }
    return mapped;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

let serperCooldownUntil = 0;

async function fetchLiveRetailFallback(params: {
  q: string;
  gl: string;
  page?: number;
  num?: number;
  strictExact?: boolean;
}): Promise<{ items: SerperShoppingItem[]; asUsd: boolean }> {
  const asUsd = params.gl.toLowerCase() !== 'pk';
  const [darazItems, priceOyeItems] = await Promise.all([
    fetchDarazLiveItems({
      q: params.q,
      page: params.page,
      num: params.num ?? 14,
      asUsd,
    }),
    (params.page ?? 1) <= 2
      ? fetchPriceOyeLiveItems({
          q: params.q,
          num: 6,
          asUsd,
        })
      : Promise.resolve([]),
  ]);

  let combined: SerperShoppingItem[] = [];
  const maxLen = Math.max(darazItems.length, priceOyeItems.length);
  for (let i = 0; i < maxLen; i++) {
    if (priceOyeItems[i]) combined.push(priceOyeItems[i]);
    if (darazItems[i]) combined.push(darazItems[i]);
  }

  // Only broaden multi-word query for general browsing feeds; NEVER broaden strict user searches
  if (combined.length === 0 && !params.strictExact) {
    const words = params.q.trim().split(/\s+/).filter(Boolean);
    if (words.length > 2) {
      const shortQ = words.slice(0, 2).join(' ');
      const retryDaraz = await fetchDarazLiveItems({
        q: shortQ,
        page: 1,
        num: params.num ?? 14,
        asUsd,
      });
      combined = retryDaraz;
    }
  }

  return { items: combined, asUsd };
}

async function fetchSerperShopping(params: {
  q: string;
  gl: string;
  hl: string;
  page?: number;
  num?: number;
  strictExact?: boolean;
}): Promise<{ items: SerperShoppingItem[]; usedUsdPricing?: boolean }> {
  const cacheKey = `${params.gl}:${params.hl}:${params.page ?? 1}:${params.num ?? 20}:${params.strictExact ? 's' : 'f'}:${params.q.toLowerCase()}`;
  const cached = serperShoppingCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < SERPER_CACHE_FRESH_MS) {
    return { items: cached.items, usedUsdPricing: cached.usedUsdPricing };
  }

  const apiKey = process.env.SERPER_API_KEY;
  if (
    !apiKey ||
    apiKey === 'MY_SERPER_API_KEY' ||
    Date.now() < serperCooldownUntil
  ) {
    const fb = await fetchLiveRetailFallback(params);
    if (fb.items.length > 0) {
      serperShoppingCache.set(cacheKey, {
        items: fb.items,
        usedUsdPricing: fb.asUsd,
        cachedAt: Date.now(),
      });
    }
    return { items: fb.items, usedUsdPricing: fb.asUsd };
  }

  const bodyPayload: Record<string, unknown> = {
    q: params.q,
    gl: params.gl,
    hl: params.hl,
    num: params.num ?? 20,
  };
  if (params.page && params.page > 1) {
    bodyPayload.page = params.page;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(SERPER_SHOPPING_URL, {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      if (
        response.status === 400 ||
        response.status === 401 ||
        response.status === 402 ||
        response.status === 403 ||
        /not enough credits/i.test(bodyText)
      ) {
        serperCooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      if (cached && cached.items.length > 0) {
        return { items: cached.items, usedUsdPricing: cached.usedUsdPricing };
      }
      const fb = await fetchLiveRetailFallback(params);
      if (fb.items.length > 0) {
        serperShoppingCache.set(cacheKey, {
          items: fb.items,
          usedUsdPricing: fb.asUsd,
          cachedAt: Date.now(),
        });
      }
      return { items: fb.items, usedUsdPricing: fb.asUsd };
    }

    const json = (await response.json()) as SerperResponse;
    const items = Array.isArray(json.shopping) ? json.shopping : [];

    if (items.length > 0) {
      if (serperShoppingCache.size >= SERPER_CACHE_MAX_ENTRIES) {
        const oldestKey = serperShoppingCache.keys().next().value;
        if (oldestKey) serperShoppingCache.delete(oldestKey);
      }
      serperShoppingCache.set(cacheKey, { items, cachedAt: Date.now() });
    }
    return { items };
  } catch {
    if (cached && cached.items.length > 0) {
      return { items: cached.items, usedUsdPricing: cached.usedUsdPricing };
    }
    const fb = await fetchLiveRetailFallback(params);
    if (fb.items.length > 0) {
      serperShoppingCache.set(cacheKey, {
        items: fb.items,
        usedUsdPricing: fb.asUsd,
        cachedAt: Date.now(),
      });
    }
    return { items: fb.items, usedUsdPricing: fb.asUsd };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchSingleQueryGrouped(params: {
  q: string;
  countryCode: string;
  gl: string;
  hl: string;
  serperPage: number;
  logicalPage: number;
  batchIndex: number;
  maxGroups: number;
  num?: number;
  maxOffers?: number;
  omitDelivery?: boolean;
  strictExact?: boolean;
}): Promise<ProductResult[]> {
  let result = await fetchSerperShopping({
    q: params.q,
    gl: params.gl,
    hl: params.hl,
    page: params.serperPage,
    num: params.num ?? 20,
    strictExact: params.strictExact,
  });
  let effectiveGl = params.gl;
  let usedGlobalFallback = Boolean(result.usedUsdPricing);

  if (result.items.length === 0 && params.gl !== 'us') {
    result = await fetchSerperShopping({
      q: params.q,
      gl: 'us',
      hl: 'en',
      page: params.serperPage,
      num: params.num ?? 20,
      strictExact: params.strictExact,
    });
    effectiveGl = 'us';
    usedGlobalFallback = true;
  }

  const filteredItems = params.strictExact
    ? result.items.filter((item) =>
        strictMatchesSearchQuery(sanitizePlainText(item.title, 200), params.q)
      )
    : result.items;

  return groupSerperShoppingItems({
    items: filteredItems,
    countryCode: params.countryCode,
    gl: effectiveGl,
    convertUsdToLocal: usedGlobalFallback,
    page: params.logicalPage,
    batchIndex: params.batchIndex,
    maxGroups: params.maxGroups,
    maxOffers: params.maxOffers,
    omitDelivery: params.omitDelivery,
  });
}

function interleaveProductLists(lists: ProductResult[][]): ProductResult[] {
  const result: ProductResult[] = [];
  const seenKeys = new Set<string>();
  const maxLen = Math.max(0, ...lists.map((l) => l.length));

  for (let i = 0; i < maxLen; i++) {
    for (const list of lists) {
      const item = list[i];
      if (!item) continue;
      const idKey = `id:${item.id}`;
      const titleKey = `t:${item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48)}`;
      const imgKey = item.imageUrl ? `i:${item.imageUrl.trim().toLowerCase()}` : '';
      const linkKey = item.offers[0]?.url ? `u:${item.offers[0].url.trim().toLowerCase()}` : '';
      if (
        seenKeys.has(idKey) ||
        seenKeys.has(titleKey) ||
        (imgKey && seenKeys.has(imgKey)) ||
        (linkKey && seenKeys.has(linkKey))
      ) {
        continue;
      }
      seenKeys.add(idKey);
      seenKeys.add(titleKey);
      if (imgKey) seenKeys.add(imgKey);
      if (linkKey) seenKeys.add(linkKey);
      result.push(item);
    }
  }
  return result;
}

interface PreferenceProfileInput {
  priceTier?: 'budget' | 'mid' | 'premium';
  topCategories?: CategoryId[];
  topKeywords?: string[];
}

const PREMIUM_CATEGORY_QUERIES: Partial<Record<CategoryId, string>> = {
  smartphones: 'iPhone 16 Pro Max flagship smartphone',
  laptops: 'MacBook Pro Dell XPS flagship laptop',
  electronics: 'Sony WH-1000XM5 iPad Pro OLED',
  watches: 'Apple Watch Ultra Garmin Fenix Tissot',
  fashion: 'Ray-Ban Nike Air Jordan designer jacket',
  home: 'Dyson V15 Nespresso espresso machine',
  sports: 'Garmin Forerunner Yonex pro equipment',
};

async function performSerperComparison(params: {
  query: string;
  countryCode: string;
  category?: CategoryId;
  language?: string;
  page?: number;
  lite?: boolean;
  preferenceProfile?: PreferenceProfileInput;
}): Promise<SearchResponse> {
  const country = getCountryByCode(params.countryCode);
  const category = params.category ?? 'all';
  const cleanQuery = sanitizePlainText(params.query, 120);
  const gl = country.code.toLowerCase();
  const hl = (params.language || 'en').toLowerCase();
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const lite = Boolean(params.lite);
  const maxOffers = lite ? 3 : 6;
  const pref = params.preferenceProfile;

  // Case 1: Custom search query entered by user -> STRICT exact-match only (zero unrelated fallback items)
  if (cleanQuery) {
    const rawMatched = await fetchSingleQueryGrouped({
      q: cleanQuery,
      countryCode: country.code,
      gl,
      hl,
      serperPage: page,
      logicalPage: page,
      batchIndex: 0,
      maxGroups: lite ? 10 : 18,
      num: lite ? 16 : 24,
      maxOffers,
      omitDelivery: lite,
      strictExact: true,
    });

    const filteredStrict = rawMatched.filter((p) =>
      strictMatchesSearchQuery(p.title, cleanQuery)
    );
    const rankedStrict = rankAndFilterComparisonFeed(filteredStrict, true).sort(
      (a, b) => {
        const aMulti = a.offers.length >= 2 ? 1 : 0;
        const bMulti = b.offers.length >= 2 ? 1 : 0;
        if (bMulti !== aMulti) return bMulti - aMulti;
        return (
          scoreStrictSearchMatch(b.title, cleanQuery) -
          scoreStrictSearchMatch(a.title, cleanQuery)
        );
      }
    );

    return {
      query: cleanQuery,
      countryCode: country.code,
      countryName: country.name,
      currency: country.currency,
      page,
      hasMore: rankedStrict.length >= (lite ? 4 : 8),
      products: rankedStrict,
      fetchedAt: new Date().toISOString(),
    };
  }

  // Case 2: Mixed Home Feed ("all" with no query) -> fetch diverse categories in parallel & interleave
  if (category === 'all') {
    const batchIdx = (page - 1) % MIXED_HOME_BATCHES.length;
    const serperPage = Math.floor((page - 1) / MIXED_HOME_BATCHES.length) + 1;
    const allSubQueries = [...MIXED_HOME_BATCHES[batchIdx]];

    // Adaptive preference injection for premium/higher-end shifts and user browsing interests
    if (pref) {
      const adaptiveQueries: string[] = [];
      const topCats = Array.isArray(pref.topCategories) ? pref.topCategories : [];
      const topKws = Array.isArray(pref.topKeywords) ? pref.topKeywords : [];

      if (pref.priceTier === 'premium') {
        const firstCat = topCats[0];
        if (firstCat && PREMIUM_CATEGORY_QUERIES[firstCat]) {
          adaptiveQueries.push(PREMIUM_CATEGORY_QUERIES[firstCat]!);
        } else {
          adaptiveQueries.push('iPhone 16 Pro flagship deal');
        }
        adaptiveQueries.push('MacBook Pro Dyson luxury watch');
      } else if (topKws.length > 0) {
        adaptiveQueries.push(
          sanitizePlainText(topKws.slice(0, 2).join(' '), 50)
        );
      } else if (topCats.length > 0) {
        const pool = CATEGORY_QUERY_POOLS[topCats[0] as Exclude<CategoryId, 'all'>];
        if (pool?.length) {
          adaptiveQueries.push(pool[(page - 1) % pool.length]);
        }
      }

      for (let idx = 0; idx < adaptiveQueries.length && idx < 2; idx++) {
        if (adaptiveQueries[idx]) {
          allSubQueries[idx] = adaptiveQueries[idx];
        }
      }
    }

    const subQueries = lite ? allSubQueries.slice(0, 3) : allSubQueries;

    const settled = await Promise.allSettled(
      subQueries.map((subQ, i) =>
        fetchSingleQueryGrouped({
          q: subQ,
          countryCode: country.code,
          gl,
          hl,
          serperPage,
          logicalPage: page,
          batchIndex: i,
          maxGroups: lite ? 5 : 8,
          num: lite ? 12 : 20,
          maxOffers,
          omitDelivery: lite,
        })
      )
    );

    const lists: ProductResult[][] = [];
    let firstError: unknown = null;
    for (const entry of settled) {
      if (entry.status === 'fulfilled') {
        lists.push(entry.value);
      } else if (!firstError) {
        firstError = entry.reason;
      }
    }

    const mixedProducts = rankAndFilterComparisonFeed(interleaveProductLists(lists));
    if (mixedProducts.length === 0 && firstError) {
      throw firstError;
    }

    return {
      query: 'Mixed Live Deals',
      countryCode: country.code,
      countryName: country.name,
      currency: country.currency,
      page,
      hasMore: true,
      products: mixedProducts,
      fetchedAt: new Date().toISOString(),
    };
  }

  // Case 3: Specific category feed -> rotate through category sub-queries & advance Serper page
  const pool = CATEGORY_QUERY_POOLS[category] ?? CATEGORY_QUERY_POOLS.smartphones;
  const q1 = pool[(page - 1) % pool.length];
  const q2 = pool[page % pool.length];
  const serperPage = Math.floor((page - 1) / pool.length) + 1;

  const settled = await Promise.allSettled([
    fetchSingleQueryGrouped({
      q: q1,
      countryCode: country.code,
      gl,
      hl,
      serperPage,
      logicalPage: page,
      batchIndex: 0,
      maxGroups: lite ? 7 : 12,
      num: lite ? 12 : 20,
      maxOffers,
      omitDelivery: lite,
    }),
    fetchSingleQueryGrouped({
      q: q2,
      countryCode: country.code,
      gl,
      hl,
      serperPage,
      logicalPage: page,
      batchIndex: 1,
      maxGroups: lite ? 7 : 12,
      num: lite ? 12 : 20,
      maxOffers,
      omitDelivery: lite,
    }),
  ]);

  const lists: ProductResult[][] = [];
  let firstError: unknown = null;
  for (const entry of settled) {
    if (entry.status === 'fulfilled') {
      lists.push(entry.value);
    } else if (!firstError) {
      firstError = entry.reason;
    }
  }

  const products = rankAndFilterComparisonFeed(interleaveProductLists(lists));
  if (products.length === 0 && firstError) {
    throw firstError;
  }

  return {
    query: `${q1} · ${q2}`,
    countryCode: country.code,
    countryName: country.name,
    currency: country.currency,
    page,
    hasMore: products.length > 0,
    products,
    fetchedAt: new Date().toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripPrototypePollution(req.body);
    }
    next();
  });

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'geolocation=(), microphone=(self), camera=()'
    );
    next();
  });

  const authRateLimiter = createRateLimiter(20, 15 * 60_000);
  const compareRateLimiter = createRateLimiter(60, 60_000);
  const mutationRateLimiter = createRateLimiter(30, 60_000);

  const setSessionCookie = (req: Request, res: Response, token: string) => {
    const isHttps =
      req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
      );
    }
  };

  app.post('/api/auth/signup', authRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawEmail = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const rawHash =
      typeof req.body?.passwordHash === 'string'
        ? req.body.passwordHash.trim().toLowerCase()
        : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!/^[a-f0-9]{64}$/.test(rawHash)) {
      res.status(400).json({ error: 'Invalid credential payload.' });
      return;
    }
    if (userStore.has(rawEmail)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const derivedHash = crypto.scryptSync(rawHash, salt, 64).toString('hex');
    const newUser: StoredUser = {
      accountId: rawEmail,
      email: rawEmail,
      salt,
      derivedHash,
      createdAt: new Date().toISOString(),
      profile: {
        fullName: '',
        email: rawEmail,
        phoneCountryCode: sanitizePlainText(req.body?.dialCode, 10) || '+1',
        phoneNumber: '',
        deliveryAddress: '',
        defaultCurrency: sanitizePlainText(req.body?.defaultCurrency, 6) || 'USD',
      },
      alerts: {
        priceDropAlerts: true,
        globalDealNotifications: true,
        accountActivityAlerts: true,
      },
      security: {
        twoFactorEnabled: false,
      },
    };
    ensureUserReferral(newUser);
    userStore.set(rawEmail, newUser);
    if (typeof req.body?.referralCode === 'string' && req.body.referralCode.trim()) {
      applyReferralForUser(newUser, req.body.referralCode);
    }
    persistUsers();

    const token = createSignedToken(rawEmail);
    setSessionCookie(req, res, token);
    res.status(201).json({
      email: rawEmail,
      token,
      profile: newUser.profile,
      alerts: newUser.alerts,
      security: newUser.security,
    });
  });

  app.post('/api/auth/login', authRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawEmail = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const rawHash =
      typeof req.body?.passwordHash === 'string'
        ? req.body.passwordHash.trim().toLowerCase()
        : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!/^[a-f0-9]{64}$/.test(rawHash)) {
      res.status(400).json({ error: 'Invalid credentials.' });
      return;
    }

    const existing = findUserForAccount(rawEmail);
    if (!existing || !existing.salt || !existing.derivedHash) {
      res.status(401).json({
        error: 'Invalid email or password. If you are new, click Create Account.',
      });
      return;
    }

    const candidate = crypto.scryptSync(rawHash, existing.salt, 64);
    const storedBuf = Buffer.from(existing.derivedHash, 'hex');
    if (
      candidate.length !== storedBuf.length ||
      !crypto.timingSafeEqual(candidate, storedBuf)
    ) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const accountKey = existing.accountId || existing.email;
    const token = createSignedToken(accountKey);
    setSessionCookie(req, res, token);
    res.json({
      email: existing.profile?.email || existing.email,
      token,
      profile: getDefaultUserProfile(existing),
      alerts: getDefaultAlerts(existing),
      security: getDefaultSecurity(existing),
    });
  });

  app.post('/api/auth/phone/send-otp', authRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const dialCode = sanitizePlainText(req.body?.phoneCountryCode, 10).replace(
      /[^\d+]/g,
      ''
    );
    const localDigits = sanitizePlainText(req.body?.phoneNumber, 24)
      .replace(/[^\d]/g, '')
      .replace(/^0+/, '');

    if (!dialCode.startsWith('+') || dialCode.length < 2) {
      res.status(400).json({ error: 'Please select a valid country dial code.' });
      return;
    }
    if (localDigits.length < 6 || localDigits.length > 14) {
      res
        .status(400)
        .json({ error: 'Please enter a valid mobile number (6–14 digits).' });
      return;
    }

    const e164 = `${dialCode}${localDigits}`;
    const otp = String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHmac = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${salt}:${e164}:${otp}`)
      .digest('hex');

    otpStore.set(e164, {
      e164,
      dialCode,
      localNumber: localDigits,
      salt,
      otpHmac,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    res.json({
      ok: true,
      e164,
      expiresInSec: 600,
      demoOtp: otp,
    });
  });

  app.post('/api/auth/phone/verify-otp', authRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const dialCode = sanitizePlainText(req.body?.phoneCountryCode, 10).replace(
      /[^\d+]/g,
      ''
    );
    const localDigits = sanitizePlainText(req.body?.phoneNumber, 24)
      .replace(/[^\d]/g, '')
      .replace(/^0+/, '');
    const otp = sanitizePlainText(req.body?.otp, 10).replace(/[^\d]/g, '');
    const defaultCurrency =
      sanitizePlainText(req.body?.defaultCurrency, 6).toUpperCase() || 'USD';

    const e164 = `${dialCode}${localDigits}`;
    const challenge = otpStore.get(e164);
    if (!challenge) {
      res.status(400).json({ error: 'Please request a verification code first.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      otpStore.delete(e164);
      res.status(400).json({ error: 'Verification code expired. Please resend.' });
      return;
    }
    if (challenge.attempts >= 5) {
      otpStore.delete(e164);
      res.status(429).json({ error: 'Too many invalid OTP attempts. Please resend.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${challenge.salt}:${e164}:${otp}`)
      .digest('hex');
    const candBuf = Buffer.from(expected, 'hex');
    const storedBuf = Buffer.from(challenge.otpHmac, 'hex');
    if (candBuf.length !== storedBuf.length || !crypto.timingSafeEqual(candBuf, storedBuf)) {
      challenge.attempts += 1;
      res.status(401).json({ error: 'Invalid 6-digit verification code.' });
      return;
    }

    otpStore.delete(e164);

    const phoneAccountKey = `phone:${e164}`;
    let user = userStore.get(phoneAccountKey);
    if (!user) {
      for (const candidate of userStore.values()) {
        const candidateE164 = `${(candidate.profile?.phoneCountryCode || '').replace(/[^\d+]/g, '')}${(candidate.profile?.phoneNumber || '').replace(/[^\d]/g, '').replace(/^0+/, '')}`;
        if (candidateE164 === e164) {
          user = candidate;
          break;
        }
      }
    }

    if (!user) {
      user = {
        accountId: phoneAccountKey,
        email: e164,
        salt: '',
        derivedHash: '',
        createdAt: new Date().toISOString(),
        profile: {
          fullName: '',
          email: '',
          phoneCountryCode: dialCode,
          phoneNumber: localDigits,
          deliveryAddress: '',
          defaultCurrency,
        },
        alerts: {
          priceDropAlerts: true,
          globalDealNotifications: true,
          accountActivityAlerts: true,
        },
        security: {
          twoFactorEnabled: false,
        },
      };
      ensureUserReferral(user);
      userStore.set(phoneAccountKey, user);
      if (typeof req.body?.referralCode === 'string' && req.body.referralCode.trim()) {
        applyReferralForUser(user, req.body.referralCode);
      }
      persistUsers();
    } else {
      ensureUserReferral(user);
    }

    const accountKey = user.accountId || user.email;
    const token = createSignedToken(accountKey);
    setSessionCookie(req, res, token);
    res.json({
      email: user.profile?.email || user.email,
      phone: e164,
      token,
      profile: getDefaultUserProfile(user, defaultCurrency),
      alerts: getDefaultAlerts(user),
      security: getDefaultSecurity(user),
    });
  });

  app.get('/api/auth/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    const displayEmail = user?.profile?.email || user?.email || session.email;
    res.json({
      email: displayEmail,
      token: session.token,
      profile: user ? getDefaultUserProfile(user) : undefined,
      alerts: user ? getDefaultAlerts(user) : undefined,
      security: user ? getDefaultSecurity(user) : undefined,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const isHttps =
      req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader(
        'Set-Cookie',
        `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`
      );
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/password', authRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const currentHash =
      typeof req.body?.currentPasswordHash === 'string'
        ? req.body.currentPasswordHash.trim().toLowerCase()
        : '';
    const newHash =
      typeof req.body?.newPasswordHash === 'string'
        ? req.body.newPasswordHash.trim().toLowerCase()
        : '';

    if (!/^[a-f0-9]{64}$/.test(newHash)) {
      res.status(400).json({ error: 'Invalid new password format.' });
      return;
    }

    if (user.derivedHash && user.salt) {
      if (!/^[a-f0-9]{64}$/.test(currentHash)) {
        res.status(400).json({ error: 'Please enter your current password.' });
        return;
      }
      const candidate = crypto.scryptSync(currentHash, user.salt, 64);
      const storedBuf = Buffer.from(user.derivedHash, 'hex');
      if (
        candidate.length !== storedBuf.length ||
        !crypto.timingSafeEqual(candidate, storedBuf)
      ) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const nextSalt = crypto.randomBytes(16).toString('hex');
    const nextDerived = crypto.scryptSync(newHash, nextSalt, 64).toString('hex');
    user.salt = nextSalt;
    user.derivedHash = nextDerived;
    persistUsers();
    res.json({ ok: true });
  });

  app.get('/api/user/state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    res.json({
      favorites: user?.favorites ?? [],
      orders: user?.orders ?? [],
      cart: user?.cart ?? [],
      profile: user ? getDefaultUserProfile(user) : undefined,
      alerts: user ? getDefaultAlerts(user) : undefined,
      security: user ? getDefaultSecurity(user) : undefined,
      searchHistory: user?.searchHistory ?? [],
    });
  });

  app.put('/api/user/profile', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const current = getDefaultUserProfile(user);
    const nextEmail = sanitizePlainText(req.body?.email, 254).toLowerCase();
    if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const nextCurrency = sanitizePlainText(req.body?.defaultCurrency, 6).toUpperCase();
    user.profile = {
      fullName: sanitizePlainText(req.body?.fullName, 100),
      email: nextEmail || current.email,
      phoneCountryCode:
        sanitizePlainText(req.body?.phoneCountryCode, 10).replace(/[^\d+]/g, '') ||
        current.phoneCountryCode,
      phoneNumber: sanitizePlainText(req.body?.phoneNumber, 24).replace(/[^\d\s-]/g, ''),
      deliveryAddress: sanitizePlainText(req.body?.deliveryAddress, 240),
      defaultCurrency:
        nextCurrency && CURRENCY_LOOKUP.has(nextCurrency)
          ? nextCurrency
          : current.defaultCurrency,
    };
    persistUsers();
    res.json({ profile: user.profile });
  });

  app.put('/api/user/alerts', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    user.alerts = {
      priceDropAlerts: Boolean(req.body?.priceDropAlerts),
      globalDealNotifications: Boolean(req.body?.globalDealNotifications),
      accountActivityAlerts: Boolean(req.body?.accountActivityAlerts),
    };
    persistUsers();
    res.json({ alerts: user.alerts });
  });

  app.put('/api/user/security', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (typeof req.body?.twoFactorEnabled === 'boolean') {
      user.security = {
        twoFactorEnabled: req.body.twoFactorEnabled,
      };
    }
    if (req.body?.clearSearchHistory === true) {
      user.searchHistory = [];
    }
    persistUsers();
    res.json({
      security: getDefaultSecurity(user),
      searchHistory: user.searchHistory ?? [],
    });
  });

  app.put('/api/user/favorites', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const incoming = Array.isArray(req.body?.favorites)
      ? (req.body.favorites as ProductResult[]).slice(0, 100)
      : [];
    user.favorites = incoming.map((p) => ({
      ...p,
      id: sanitizePlainText(p.id, 120),
      title: sanitizePlainText(p.title, 200),
      brand: sanitizePlainText(p.brand, 60),
      bestStore: sanitizePlainText(p.bestStore, 80),
      formattedBestPrice: sanitizePlainText(p.formattedBestPrice, 40),
      imageUrl: sanitizeHttpsUrl(p.imageUrl),
      offers: sanitizeStoredOffers(p.offers),
    }));
    persistUsers();
    res.json({ favorites: user.favorites });
  });

  app.put('/api/user/cart', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const incoming = Array.isArray(req.body?.cart)
      ? (req.body.cart as CartItem[]).slice(0, 50)
      : [];
    user.cart = incoming
      .filter((c) => c && c.product && typeof c.product.title === 'string')
      .map((c) => ({
        id: sanitizePlainText(c.id, 140),
        storeIndex: Math.max(0, Math.min(10, Math.floor(Number(c.storeIndex) || 0))),
        quantity: Math.max(1, Math.min(20, Math.floor(Number(c.quantity) || 1))),
        product: {
          ...c.product,
          id: sanitizePlainText(c.product.id, 120),
          title: sanitizePlainText(c.product.title, 200),
          brand: sanitizePlainText(c.product.brand, 60),
          bestStore: sanitizePlainText(c.product.bestStore, 80),
          formattedBestPrice: sanitizePlainText(c.product.formattedBestPrice, 40),
          imageUrl: sanitizeHttpsUrl(c.product.imageUrl),
          offers: sanitizeStoredOffers(c.product.offers),
        },
      }));
    persistUsers();
    res.json({ cart: user.cart });
  });

  app.post('/api/user/orders', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const body = req.body ?? {};
    const validMethods = new Set<PaymentMethod>([
      'cod',
      'pay_after_delivery',
      'card',
      'bank_transfer',
      'wallet',
    ]);
    const paymentMethod: PaymentMethod = validMethods.has(body.paymentMethod)
      ? body.paymentMethod
      : 'cod';

    const fullName = sanitizePlainText(body.shipping?.fullName, 100);
    const phoneCountryCode = sanitizePlainText(
      body.shipping?.phoneCountryCode,
      10
    );
    const phoneNumber = sanitizePlainText(body.shipping?.phoneNumber, 30);
    const streetAddress = sanitizePlainText(body.shipping?.streetAddress, 200);
    const city = sanitizePlainText(body.shipping?.city, 80);
    const postalCode = sanitizePlainText(body.shipping?.postalCode, 20);

    if (!fullName || !phoneNumber || !streetAddress || !city || !postalCode) {
      res.status(400).json({ error: 'Please complete all shipping fields.' });
      return;
    }

    const orderNum = crypto.randomInt(10000, 99999);
    const orderCurrency = sanitizePlainText(body.currency, 8) || 'USD';
    const currMeta = CURRENCY_LOOKUP.get(orderCurrency);
    const defaultFee = currMeta
      ? orderCurrency === 'PKR'
        ? 10
        : Math.max(0.01, Math.round((10 / 278.5) * currMeta.rateFromUSD * 100) / 100)
      : 0.04;
    const platformFee =
      typeof body.platformFee === 'number' && Number.isFinite(body.platformFee) && body.platformFee >= 0
        ? body.platformFee
        : defaultFee;

    const order: OrderRecord = {
      id: `#PHG-${orderNum}`,
      createdAt: new Date().toISOString(),
      productTitle: sanitizePlainText(body.productTitle, 200),
      productImageUrl: sanitizeHttpsUrl(body.productImageUrl),
      storeName: sanitizePlainText(body.storeName, 80),
      unitPrice: Number(body.unitPrice) || 0,
      formattedUnitPrice: sanitizePlainText(body.formattedUnitPrice, 40),
      quantity: Math.max(1, Math.min(20, Math.floor(Number(body.quantity) || 1))),
      subtotal: Number(body.subtotal) || 0,
      shippingFee: Number(body.shippingFee) || 0,
      platformFee,
      total: Number(body.total) || 0,
      formattedSubtotal: sanitizePlainText(body.formattedSubtotal, 40),
      formattedShipping: sanitizePlainText(body.formattedShipping, 40),
      formattedPlatformFee: sanitizePlainText(body.formattedPlatformFee, 40),
      formattedTotal: sanitizePlainText(body.formattedTotal, 40),
      currency: orderCurrency,
      shipping: {
        fullName,
        phoneCountryCode,
        phoneNumber,
        streetAddress,
        city,
        postalCode,
      },
      paymentMethod,
      status: 'Confirmed',
    };

    user.orders = [order, ...(user.orders ?? [])].slice(0, 100);
    persistUsers();
    res.status(201).json({ order, orders: user.orders });
  });

  app.get('/api/geo', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const headerCountry = String(
        req.headers['x-appengine-country'] ??
          req.headers['cf-ipcountry'] ??
          req.headers['x-vercel-ip-country'] ??
          req.headers['x-country-code'] ??
          ''
      )
        .trim()
        .toUpperCase();

      if (
        headerCountry &&
        headerCountry !== 'ZZ' &&
        headerCountry !== 'XX' &&
        VALID_COUNTRY_CODES.has(headerCountry)
      ) {
        res.json({ countryCode: headerCountry, detectedBy: 'header' });
        return;
      }

      const forwarded = String(req.headers['x-forwarded-for'] ?? '')
        .split(',')[0]
        .trim();
      const clientIp = forwarded || req.socket.remoteAddress || '';

      if (clientIp && !isPrivateIp(clientIp)) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1200);
        try {
          const geoRes = await fetch(
            `https://ipwho.is/${encodeURIComponent(clientIp)}`,
            { signal: controller.signal }
          );
          if (geoRes.ok) {
            const geoJson = (await geoRes.json()) as {
              success?: boolean;
              country_code?: string;
            };
            const code = String(geoJson?.country_code ?? '').toUpperCase();
            if (geoJson?.success !== false && VALID_COUNTRY_CODES.has(code)) {
              res.json({ countryCode: code, detectedBy: 'ip' });
              return;
            }
          }
        } catch {
          // Ignore timeout
        } finally {
          clearTimeout(timer);
        }
      }

      res.json({ countryCode: null, detectedBy: 'client_fallback' });
    } catch {
      res.json({ countryCode: null, detectedBy: 'client_fallback' });
    }
  });

  app.post('/api/compare', compareRateLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const {
        query,
        countryCode,
        category,
        language,
        page,
        lite,
        targetCurrency,
        preferenceProfile,
      } = req.body ?? {};
      const safeCountry =
        typeof countryCode === 'string' && countryCode.trim()
          ? countryCode.trim().toUpperCase().slice(0, 2)
          : 'US';
      const safeCategory = (
        typeof category === 'string' ? category : 'all'
      ) as CategoryId;
      const safePage =
        typeof page === 'number' && Number.isFinite(page) && page >= 1
          ? Math.min(100, Math.floor(page))
          : 1;
      const cleanQuery =
        typeof query === 'string' ? sanitizePlainText(query, 120) : '';

      // Record recent search query per user (if non-empty)
      if (cleanQuery) {
        const user = findUserForAccount(session.email);
        if (user) {
          const prev = Array.isArray(user.searchHistory) ? user.searchHistory : [];
          user.searchHistory = [
            cleanQuery,
            ...prev.filter((q) => q.toLowerCase() !== cleanQuery.toLowerCase()),
          ].slice(0, 20);
          persistUsers();
        }
      }

      const data = await performSerperComparison({
        query: cleanQuery,
        countryCode: safeCountry,
        category: safeCategory,
        language: typeof language === 'string' ? language : 'en',
        page: safePage,
        lite: Boolean(lite),
        preferenceProfile:
          preferenceProfile && typeof preferenceProfile === 'object'
            ? (preferenceProfile as PreferenceProfileInput)
            : undefined,
      });

      const requestedCurrency =
        typeof targetCurrency === 'string'
          ? targetCurrency.trim().toUpperCase()
          : '';
      const targetMeta = requestedCurrency
        ? CURRENCY_LOOKUP.get(requestedCurrency)
        : undefined;
      const sourceCountry = getCountryByCode(safeCountry);

      if (targetMeta && targetMeta.currency !== sourceCountry.currency) {
        const ratio = targetMeta.rateFromUSD / sourceCountry.rateFromUSD;
        data.currency = targetMeta.currency;
        data.products = data.products.map((prod) => {
          const convertedOffers = prod.offers.map((offer) => {
            const nextPrice = offer.price * ratio;
            return {
              ...offer,
              price: nextPrice,
              formattedPrice: formatLocalPrice(
                nextPrice,
                targetMeta.currency,
                targetMeta.symbol
              ),
            };
          });
          const best = convertedOffers[0];
          return {
            ...prod,
            bestPrice: best ? best.price : prod.bestPrice * ratio,
            formattedBestPrice: best
              ? best.formattedPrice
              : formatLocalPrice(
                  prod.bestPrice * ratio,
                  targetMeta.currency,
                  targetMeta.symbol
                ),
            offers: convertedOffers,
          };
        });
      }

      res.json(data);
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const safeMessage =
        rawMessage === 'MISSING_SERPER_API_KEY'
          ? 'Live shopping API key is not configured on the server.'
          : /not enough credits/i.test(rawMessage)
            ? 'Live shopping API credits are exhausted. Please renew your SERPER_API_KEY credits.'
            : 'Unable to fetch live store listings right now.';
      console.error('[/api/compare] Upstream error');
      res.status(502).json({
        error: safeMessage,
      });
    }
  });

  const MONTHLY_PRIZE_TITLE = 'Rs. 1,000 Shopping Voucher';
  const MONTHLY_PRIZE_BASE_PKR = 1000;
  const MAX_DAILY_SHARES = 3;
  const BASE_FREE_PARTICIPANTS = 1482;

  function getTodayUtcDate(): string {
    return new Date().toISOString().slice(0, 10);
  }

  function getCurrentMonthKey(): string {
    return new Date().toISOString().slice(0, 7);
  }

  function getCurrentMonthLabel(): string {
    return new Date().toLocaleString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }

  function getNextMonthlyDrawIso(): string {
    const now = new Date();
    const next = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
    );
    return next.toISOString();
  }

  function getRecentMonthlyWinners(): RewardWinner[] {
    const now = new Date();
    const seeds = [
      { id: 'win-1', name: 'Hamza K.', city: 'Quetta' },
      { id: 'win-2', name: 'Ayesha R.', city: 'Lahore' },
      { id: 'win-3', name: 'Bilal M.', city: 'Karachi' },
      { id: 'win-4', name: 'Sara T.', city: 'Islamabad' },
    ];
    return seeds.map((entry, idx) => {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (idx + 1), 1)
      );
      const monthName = d.toLocaleString('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
      return {
        id: entry.id,
        name: entry.name,
        city: entry.city,
        prizeTitle: MONTHLY_PRIZE_TITLE,
        status: 'Delivered',
        monthLabel: idx === 0 ? `Last Month (${monthName})` : `${monthName} Draw`,
      };
    });
  }

  function getUserRewards(user: StoredUser): UserRewardsProgress {
    const today = getTodayUtcDate();
    const thisMonth = getCurrentMonthKey();
    const raw = user.rewards;
    const sameShareDay = raw?.lastShareDate === today;
    const sameMonth = raw?.currentMonthKey === thisMonth;

    const normalized: UserRewardsProgress = {
      currentMonthKey: thisMonth,
      tickets:
        sameMonth && typeof raw?.tickets === 'number' && raw.tickets >= 0
          ? raw.tickets
          : 0,
      lastCheckInDate: raw?.lastCheckInDate ?? '',
      lastShareDate: sameShareDay ? today : '',
      sharesToday: sameShareDay ? raw?.sharesToday ?? 0 : 0,
      submittedOrderIds:
        sameMonth && Array.isArray(raw?.submittedOrderIds)
          ? raw!.submittedOrderIds
          : [],
    };
    if (raw && !sameMonth) {
      user.rewards = normalized;
      persistUsers();
    }
    return normalized;
  }

  function buildRewardsPayload(user: StoredUser) {
    const today = getTodayUtcDate();
    const thisMonth = getCurrentMonthKey();
    const progress = getUserRewards(user);
    const referral = ensureUserReferral(user);
    let activeParticipants = BASE_FREE_PARTICIPANTS;
    for (const stored of userStore.values()) {
      if (
        stored.rewards?.currentMonthKey === thisMonth &&
        (stored.rewards?.tickets ?? 0) > 0
      ) {
        activeParticipants += 1;
      }
    }
    return {
      tickets: progress.tickets,
      totalFreeParticipants: activeParticipants,
      nextDrawAt: getNextMonthlyDrawIso(),
      currentMonthLabel: getCurrentMonthLabel(),
      monthlyPrizeTitle: MONTHLY_PRIZE_TITLE,
      monthlyPrizeBasePkr: MONTHLY_PRIZE_BASE_PKR,
      checkedInToday: progress.lastCheckInDate === today,
      sharesToday: progress.sharesToday,
      maxDailyShares: MAX_DAILY_SHARES,
      submittedOrderIds: progress.submittedOrderIds,
      recentWinners: getRecentMonthlyWinners(),
      referralCode: referral.referralCode,
      referralCount: referral.referralCount,
      referralTarget: REFERRAL_TARGET,
      referralFriends: referral.referralFriends,
      referredByCode: referral.referredByCode,
      referralVoucherUnlocked: referral.referralVoucherUnlocked,
      referralVoucherCode: referral.referralVoucherCode,
      referralVoucherRedeemed: referral.referralVoucherRedeemed,
      referralVoucherAmountPkr: REFERRAL_VOUCHER_BASE_PKR,
    };
  }

  app.get('/api/rewards/state', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json(buildRewardsPayload(user));
  });

  app.post('/api/rewards/checkin', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const today = getTodayUtcDate();
    const current = getUserRewards(user);
    if (current.lastCheckInDate === today) {
      res.status(409).json({
        error: 'You already claimed your free daily check-in ticket today.',
        rewards: buildRewardsPayload(user),
      });
      return;
    }
    user.rewards = {
      ...current,
      tickets: current.tickets + 1,
      lastCheckInDate: today,
    };
    persistUsers();
    res.json({
      awarded: 1,
      rewards: buildRewardsPayload(user),
    });
  });

  app.post('/api/rewards/share', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const today = getTodayUtcDate();
    const current = getUserRewards(user);
    if (current.sharesToday >= MAX_DAILY_SHARES) {
      res.status(409).json({
        error: `Daily free share ticket limit (${MAX_DAILY_SHARES}/day) reached. Come back tomorrow!`,
        rewards: buildRewardsPayload(user),
      });
      return;
    }
    user.rewards = {
      ...current,
      tickets: current.tickets + 2,
      lastShareDate: today,
      sharesToday: current.sharesToday + 1,
    };
    persistUsers();
    res.json({
      awarded: 2,
      rewards: buildRewardsPayload(user),
    });
  });

  app.post('/api/rewards/submit-order', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const rawOrderId = sanitizePlainText(req.body?.orderId, 48).toUpperCase();
    if (!/^[A-Z0-9#-]{4,40}$/.test(rawOrderId)) {
      res.status(400).json({
        error: 'Enter a valid store Order ID (4–40 letters, digits, # or -).',
      });
      return;
    }
    const current = getUserRewards(user);
    if (current.submittedOrderIds.includes(rawOrderId)) {
      res.status(409).json({
        error: 'This Order ID has already been entered in this month’s free draw.',
        rewards: buildRewardsPayload(user),
      });
      return;
    }
    user.rewards = {
      ...current,
      tickets: current.tickets + 3,
      submittedOrderIds: [rawOrderId, ...current.submittedOrderIds].slice(0, 50),
    };
    persistUsers();
    res.json({
      awarded: 3,
      rewards: buildRewardsPayload(user),
    });
  });

  app.post('/api/rewards/referral/apply', mutationRateLimiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = extractSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = findUserForAccount(session.email);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const outcome = applyReferralForUser(user, req.body?.referralCode);
    if (!outcome.ok) {
      res.status(400).json({
        error: outcome.error || 'Could not apply referral code.',
        rewards: buildRewardsPayload(user),
      });
      return;
    }
    res.json({
      applied: true,
      rewards: buildRewardsPayload(user),
    });
  });

  const MANIFEST_PAYLOAD = {
    id: '/',
    name: 'PriceHub Global',
    short_name: 'PriceHub',
    description:
      'Real-time global price comparison across 195+ countries and local stores.',
    theme_color: '#DC2626',
    background_color: '#ffffff',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
    start_url: '/',
    scope: '/',
    categories: ['shopping', 'lifestyle'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };

  app.get('/manifest.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.json(MANIFEST_PAYLOAD);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof (err as { status?: unknown })?.status === 'number'
        ? ((err as { status: number }).status >= 400 &&
          (err as { status: number }).status < 500
            ? (err as { status: number }).status
            : 400)
        : 500;
    const message =
      status === 400
        ? 'Invalid request payload.'
        : 'Unable to process request right now.';
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PriceHub Global server listening on http://localhost:${PORT}`);
  });
}

startServer();
