import type {
  AlertPreferences,
  ProductResult,
  SecurityPreferences,
  UserProfile,
} from '../types';

export interface PasswordStrength {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isStrong: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{8,512}\.[A-Za-z0-9_-]{16,256}$/;
const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1)$/i;

export function validateEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

export function validatePasswordStrength(password: string): PasswordStrength {
  const minLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  return {
    minLength,
    hasUpper,
    hasLower,
    hasNumber,
    hasSpecial,
    isStrong: minLength && hasUpper && hasLower && hasNumber && hasSpecial,
  };
}

export async function sha256HashPassword(
  email: string,
  password: string
): Promise<string> {
  const normalized = `${email.trim().toLowerCase()}:${password}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);

  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  throw new Error('Secure Web Crypto API is required in this browser.');
}

export function sanitizePlainText(raw: unknown, maxLen = 220): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/(javascript|vbscript|data):/gi, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSearchQuery(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/(javascript|vbscript|data):/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/[\u0000-\u001F\u007F<>`"'\\{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function readSafeUrlQueryParam(paramName: string): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get(paramName);
    return raw ? sanitizeSearchQuery(raw) : '';
  } catch {
    return '';
  }
}

export function isSafeExternalHttpsUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    if (!parsed.hostname || PRIVATE_HOST_REGEX.test(parsed.hostname)) {
      return false;
    }
    if (
      /^(play\.google\.com|apps\.apple\.com|itunes\.apple\.com)$/i.test(
        parsed.hostname
      ) ||
      /\.(onelink\.me|app\.link|page\.link|adjust\.com)$/i.test(parsed.hostname) ||
      /^(onelink\.me|app\.adjust\.com|click\.daraz\.pk)$/i.test(parsed.hostname)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const APP_TRIGGER_PARAMS = [
  'af_dp',
  'af_web_dp',
  'deep_link',
  'deeplink',
  'onelink',
  'app_redirect',
  'openapp',
  'open_app',
  'from_app',
  'is_app',
  'launchapp',
  'fbclid',
  'gclid',
];

const MOBILE_HOST_REWRITES: Record<string, string> = {
  'm.daraz.pk': 'www.daraz.pk',
  'm.aliexpress.com': 'www.aliexpress.com',
  'm.alibaba.com': 'www.alibaba.com',
  'm.olx.com.pk': 'www.olx.com.pk',
  'm.priceoye.pk': 'priceoye.pk',
  'm.telemart.pk': 'www.telemart.pk',
  'm.amazon.com': 'www.amazon.com',
};

function unwrapRedirectTarget(parsed: URL): URL {
  const host = parsed.hostname.toLowerCase();
  if (host.includes('google.') && (parsed.pathname === '/url' || parsed.pathname === '/aclk')) {
    const inner =
      parsed.searchParams.get('adurl') ||
      parsed.searchParams.get('url') ||
      parsed.searchParams.get('q');
    if (inner && /^https?:\/\//i.test(inner)) {
      try {
        return new URL(inner);
      } catch {
        return parsed;
      }
    }
  }
  return parsed;
}

export function sanitizeExternalHttpsUrl(
  rawUrl: unknown,
  fallbackQuery = 'shopping'
): string {
  if (typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    if (isSafeExternalHttpsUrl(trimmed)) {
      try {
        let parsed = unwrapRedirectTarget(new URL(trimmed));
        if (!isSafeExternalHttpsUrl(parsed.toString())) {
          throw new Error('Unsafe unwrapped URL');
        }
        parsed.protocol = 'https:';
        const loweredHost = parsed.hostname.toLowerCase();
        if (MOBILE_HOST_REWRITES[loweredHost]) {
          parsed.hostname = MOBILE_HOST_REWRITES[loweredHost];
        }
        for (const param of APP_TRIGGER_PARAMS) {
          parsed.searchParams.delete(param);
        }
        if (parsed.searchParams.get('utm_medium')?.toLowerCase() === 'app') {
          parsed.searchParams.delete('utm_medium');
        }
        return parsed.toString();
      } catch {
        // Fall through to safe web search URL
      }
    }
  }
  const safeQ = sanitizeSearchQuery(fallbackQuery) || 'deals';
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(safeQ)}`;
}

function computeStorageIntegrityTag(namespace: string, payloadJson: string): string {
  const originScope =
    typeof window !== 'undefined' ? window.location.origin : 'pricehub-ssr';
  const input = `PHG_TAMPER_GUARD_V2|${originScope}|${namespace}|${payloadJson}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

interface ProtectedStorageEnvelope<T> {
  v: 2;
  ns: string;
  sig: string;
  data: T;
}

export function encodeTamperProtectedJson<T>(namespace: string, data: T): string {
  const serializedData = JSON.stringify(data);
  const sig = computeStorageIntegrityTag(namespace, serializedData);
  const envelope: ProtectedStorageEnvelope<T> = {
    v: 2,
    ns: namespace,
    sig,
    data,
  };
  return JSON.stringify(envelope);
}

export function decodeTamperProtectedJson<T>(
  namespace: string,
  raw: string | null,
  validateData: (candidate: unknown) => candidate is T,
  allowLegacyUnwrapped = false
): { data: T; needsRewrap: boolean } | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ProtectedStorageEnvelope<unknown>>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.v === 2 &&
      parsed.ns === namespace &&
      typeof parsed.sig === 'string' &&
      'data' in parsed
    ) {
      const serializedData = JSON.stringify(parsed.data);
      const expectedSig = computeStorageIntegrityTag(namespace, serializedData);
      if (parsed.sig !== expectedSig) {
        return null;
      }
      if (!validateData(parsed.data)) {
        return null;
      }
      return { data: parsed.data, needsRewrap: false };
    }

    if (allowLegacyUnwrapped && validateData(parsed)) {
      return { data: parsed, needsRewrap: true };
    }
    return null;
  } catch {
    return null;
  }
}

export interface StoredSessionShape {
  email: string;
  token: string;
  phone?: string;
  profile?: UserProfile;
  alerts?: AlertPreferences;
  security?: SecurityPreferences;
}

export function isValidStoredSession(
  candidate: unknown
): candidate is StoredSessionShape {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.token !== 'string' || !TOKEN_FORMAT_REGEX.test(obj.token)) {
    return false;
  }
  if (typeof obj.email !== 'string' || obj.email.length === 0 || obj.email.length > 254) {
    return false;
  }
  if (obj.profile !== undefined) {
    if (!obj.profile || typeof obj.profile !== 'object') return false;
    const p = obj.profile as Record<string, unknown>;
    if (
      typeof p.fullName !== 'string' ||
      typeof p.email !== 'string' ||
      typeof p.phoneCountryCode !== 'string' ||
      typeof p.phoneNumber !== 'string' ||
      typeof p.deliveryAddress !== 'string' ||
      typeof p.defaultCurrency !== 'string'
    ) {
      return false;
    }
  }
  return true;
}

export function sanitizeStoredSession(session: StoredSessionShape): StoredSessionShape {
  return {
    email: sanitizePlainText(session.email, 254),
    token: session.token.trim(),
    phone: session.phone ? sanitizePlainText(session.phone, 32) : undefined,
    profile: session.profile
      ? {
          fullName: sanitizePlainText(session.profile.fullName, 100),
          email: sanitizePlainText(session.profile.email, 254),
          phoneCountryCode: sanitizePlainText(
            session.profile.phoneCountryCode,
            10
          ).replace(/[^\d+]/g, ''),
          phoneNumber: sanitizePlainText(session.profile.phoneNumber, 24).replace(
            /[^\d\s-]/g,
            ''
          ),
          deliveryAddress: sanitizePlainText(session.profile.deliveryAddress, 240),
          defaultCurrency:
            sanitizePlainText(session.profile.defaultCurrency, 6).toUpperCase() ||
            'USD',
        }
      : undefined,
    alerts: session.alerts
      ? {
          priceDropAlerts: Boolean(session.alerts.priceDropAlerts),
          globalDealNotifications: Boolean(session.alerts.globalDealNotifications),
          accountActivityAlerts: Boolean(session.alerts.accountActivityAlerts),
        }
      : undefined,
    security: session.security
      ? {
          twoFactorEnabled: Boolean(session.security.twoFactorEnabled),
        }
      : undefined,
  };
}

export function isSafeImageUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (
    (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) &&
    !trimmed.includes('..') &&
    !/[<>"'`\\]/.test(trimmed)
  ) {
    return true;
  }
  return isSafeExternalHttpsUrl(trimmed);
}

export function isValidCachedProductList(
  candidate: unknown
): candidate is ProductResult[] {
  if (!Array.isArray(candidate) || candidate.length === 0) return false;
  for (const item of candidate) {
    if (!item || typeof item !== 'object') return false;
    const prod = item as Partial<ProductResult>;
    if (
      typeof prod.id !== 'string' ||
      typeof prod.title !== 'string' ||
      typeof prod.bestPrice !== 'number' ||
      !Array.isArray(prod.offers) ||
      prod.offers.length < 1
    ) {
      return false;
    }
    if (prod.imageUrl && !isSafeImageUrl(prod.imageUrl)) {
      return false;
    }
    for (const offer of prod.offers) {
      if (!offer || typeof offer !== 'object') return false;
      if (offer.url && !isSafeExternalHttpsUrl(offer.url)) {
        return false;
      }
    }
  }
  return true;
}

export class ClientRateLimiter {
  private timestamps: number[] = [];
  private readonly maxAttempts: number;
  private readonly windowMs: number;

  constructor(maxAttempts: number, windowMs: number) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  checkAndRecord(): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((ts) => now - ts < this.windowMs);

    if (this.timestamps.length >= this.maxAttempts) {
      const oldest = this.timestamps[0];
      const retryAfterSec = Math.max(
        1,
        Math.ceil((this.windowMs - (now - oldest)) / 1000)
      );
      return { allowed: false, retryAfterSec };
    }

    this.timestamps.push(now);
    return { allowed: true, retryAfterSec: 0 };
  }

  reset(): void {
    this.timestamps = [];
  }
}
