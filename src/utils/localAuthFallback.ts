import type {
  AlertPreferences,
  CartItem,
  OrderRecord,
  ProductResult,
  SecurityPreferences,
  UserProfile,
} from '../types';
import {
  decodeTamperProtectedJson,
  encodeTamperProtectedJson,
  sanitizePlainText,
} from './security';

const LOCAL_ACCOUNTS_KEY = 'pricehub_local_accounts_v1';
const LOCAL_OTP_KEY = 'pricehub_local_otp_v1';

export type SafeJsonFetchResult<T> =
  | {
      status: 'ok';
      httpStatus: number;
      ok: boolean;
      data: T;
    }
  | {
      status: 'unavailable';
      httpStatus?: number;
    };

export async function tryFetchJson<T = Record<string, unknown>>(
  url: string,
  init?: RequestInit
): Promise<SafeJsonFetchResult<T>> {
  try {
    const res = await fetch(url, init);
    const rawText = await res.text();
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { status: 'unavailable', httpStatus: res.status };
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      contentType.includes('text/html') ||
      trimmed.startsWith('<!') ||
      trimmed.startsWith('<html')
    ) {
      return { status: 'unavailable', httpStatus: res.status };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { status: 'unavailable', httpStatus: res.status };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { status: 'unavailable', httpStatus: res.status };
    }
    return {
      status: 'ok',
      httpStatus: res.status,
      ok: res.ok,
      data: parsed as T,
    };
  } catch {
    return { status: 'unavailable' };
  }
}

export interface LocalAccountRecord {
  accountId: string;
  email: string;
  phone?: string;
  salt: string;
  passwordVerifier: string;
  createdAt: string;
  profile: UserProfile;
  alerts: AlertPreferences;
  security: SecurityPreferences;
  favorites?: ProductResult[];
  cart?: CartItem[];
  orders?: OrderRecord[];
}

interface LocalOtpEntry {
  e164: string;
  otp: string;
  expiresAt: number;
}

function getRandomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
  }
  throw new Error('Secure Web Crypto API is required in this browser.');
}

function timingSafeHexEquals(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function createLocalToken(accountId: string): Promise<string> {
  const accountDigest = (await sha256Hex(`phg-local:${accountId}`)).slice(0, 24);
  const nonce = getRandomHex(16);
  return `local_${accountDigest}.${nonce}`;
}

export function isLocalFallbackToken(token: string | undefined | null): boolean {
  return typeof token === 'string' && token.startsWith('local_');
}

function isValidLocalAccountMap(
  candidate: unknown
): candidate is Record<string, LocalAccountRecord> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }
  for (const val of Object.values(candidate)) {
    if (!val || typeof val !== 'object') return false;
    const rec = val as Partial<LocalAccountRecord>;
    if (
      typeof rec.accountId !== 'string' ||
      typeof rec.email !== 'string' ||
      typeof rec.salt !== 'string' ||
      typeof rec.passwordVerifier !== 'string' ||
      !rec.profile ||
      typeof rec.profile !== 'object'
    ) {
      return false;
    }
  }
  return true;
}

function readLocalAccounts(): Record<string, LocalAccountRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return {};
    const decoded = decodeTamperProtectedJson(
      LOCAL_ACCOUNTS_KEY,
      raw,
      isValidLocalAccountMap,
      false
    );
    return decoded ? decoded.data : {};
  } catch {
    return {};
  }
}

function writeLocalAccounts(accounts: Record<string, LocalAccountRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_ACCOUNTS_KEY,
      encodeTamperProtectedJson(LOCAL_ACCOUNTS_KEY, accounts)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function buildDefaultProfile(
  accountId: string,
  dialCode = '+1',
  defaultCurrency = 'USD',
  phoneNumber = ''
): UserProfile {
  return {
    fullName: '',
    email: accountId.startsWith('phone:') ? '' : accountId,
    phoneCountryCode: sanitizePlainText(dialCode, 10) || '+1',
    phoneNumber: sanitizePlainText(phoneNumber, 24),
    deliveryAddress: '',
    defaultCurrency: sanitizePlainText(defaultCurrency, 6).toUpperCase() || 'USD',
  };
}

function buildDefaultAlerts(): AlertPreferences {
  return {
    priceDropAlerts: true,
    globalDealNotifications: true,
    accountActivityAlerts: true,
  };
}

function buildDefaultSecurity(): SecurityPreferences {
  return {
    twoFactorEnabled: false,
  };
}

export interface LocalAuthResponse {
  ok: boolean;
  error?: string;
  email?: string;
  phone?: string;
  token?: string;
  profile?: UserProfile;
  alerts?: AlertPreferences;
  security?: SecurityPreferences;
}

export async function localSignupEmail(params: {
  email: string;
  passwordHash: string;
  dialCode: string;
  defaultCurrency: string;
}): Promise<LocalAuthResponse> {
  const cleanEmail = sanitizePlainText(params.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!/^[a-f0-9]{64}$/i.test(params.passwordHash)) {
    return { ok: false, error: 'Invalid credential payload.' };
  }

  const accounts = readLocalAccounts();
  if (accounts[cleanEmail]) {
    return {
      ok: false,
      error: 'An account with this email already exists. Please sign in.',
    };
  }

  const salt = getRandomHex(16);
  const passwordVerifier = await sha256Hex(`${salt}:${params.passwordHash.toLowerCase()}`);

  const record: LocalAccountRecord = {
    accountId: cleanEmail,
    email: cleanEmail,
    salt,
    passwordVerifier,
    createdAt: new Date().toISOString(),
    profile: buildDefaultProfile(cleanEmail, params.dialCode, params.defaultCurrency),
    alerts: buildDefaultAlerts(),
    security: buildDefaultSecurity(),
  };

  accounts[cleanEmail] = record;
  writeLocalAccounts(accounts);

  const token = await createLocalToken(cleanEmail);
  return {
    ok: true,
    email: record.email,
    token,
    profile: record.profile,
    alerts: record.alerts,
    security: record.security,
  };
}

export async function localLoginEmail(params: {
  email: string;
  passwordHash: string;
}): Promise<LocalAuthResponse> {
  const cleanEmail = sanitizePlainText(params.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!/^[a-f0-9]{64}$/i.test(params.passwordHash)) {
    return { ok: false, error: 'Invalid credential payload.' };
  }

  const accounts = readLocalAccounts();
  const record = accounts[cleanEmail];
  if (!record || !record.salt || !record.passwordVerifier) {
    return {
      ok: false,
      error:
        'No account found for this email on this browser. Please select Create Account first.',
    };
  }

  const computedVerifier = await sha256Hex(
    `${record.salt}:${params.passwordHash.toLowerCase()}`
  );
  if (!timingSafeHexEquals(computedVerifier, record.passwordVerifier)) {
    return { ok: false, error: 'Incorrect email or password.' };
  }

  const token = await createLocalToken(record.accountId);
  return {
    ok: true,
    email: record.email,
    token,
    profile: record.profile,
    alerts: record.alerts,
    security: record.security,
  };
}

export function localSendPhoneOtp(params: {
  phoneCountryCode: string;
  phoneNumber: string;
}): { ok: boolean; error?: string; demoOtp?: string } {
  const dialCode = sanitizePlainText(params.phoneCountryCode, 10);
  const digits = sanitizePlainText(params.phoneNumber, 24).replace(/[^\d]/g, '');
  if (!/^\+\d{1,4}$/.test(dialCode) || digits.length < 5 || digits.length > 15) {
    return { ok: false, error: 'Please enter a valid phone number.' };
  }

  const e164 = `${dialCode}${digits}`;
  let otpNum = 100000;
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    otpNum = 100000 + (arr[0] % 900000);
  } else {
    otpNum = 100000 + Math.floor(Math.random() * 900000);
  }
  const otp = String(otpNum);
  const entry: LocalOtpEntry = {
    e164,
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000,
  };

  try {
    window.sessionStorage.setItem(LOCAL_OTP_KEY, JSON.stringify(entry));
  } catch {
    return { ok: false, error: 'Browser storage is unavailable.' };
  }

  return { ok: true, demoOtp: otp };
}

export async function localVerifyPhoneOtp(params: {
  phoneCountryCode: string;
  phoneNumber: string;
  otp: string;
  defaultCurrency: string;
}): Promise<LocalAuthResponse> {
  const dialCode = sanitizePlainText(params.phoneCountryCode, 10);
  const digits = sanitizePlainText(params.phoneNumber, 24).replace(/[^\d]/g, '');
  const cleanOtp = sanitizePlainText(params.otp, 8).replace(/[^\d]/g, '');
  const e164 = `${dialCode}${digits}`;

  let stored: LocalOtpEntry | null = null;
  try {
    const raw = window.sessionStorage.getItem(LOCAL_OTP_KEY);
    if (raw) {
      stored = JSON.parse(raw) as LocalOtpEntry;
    }
  } catch {
    stored = null;
  }

  if (!stored || stored.e164 !== e164) {
    return {
      ok: false,
      error: 'Verification code expired or not found. Please request a new code.',
    };
  }
  if (Date.now() > stored.expiresAt) {
    try {
      window.sessionStorage.removeItem(LOCAL_OTP_KEY);
    } catch {
      // Ignore storage errors
    }
    return {
      ok: false,
      error: 'Verification code expired. Please request a new code.',
    };
  }
  if (!timingSafeHexEquals(cleanOtp, stored.otp)) {
    return { ok: false, error: 'Incorrect 6-digit verification code.' };
  }

  try {
    window.sessionStorage.removeItem(LOCAL_OTP_KEY);
  } catch {
    // Ignore storage errors
  }

  const accountId = `phone:${e164}`;
  const accounts = readLocalAccounts();
  let record = accounts[accountId];
  if (!record) {
    record = {
      accountId,
      email: e164,
      phone: e164,
      salt: getRandomHex(16),
      passwordVerifier: '',
      createdAt: new Date().toISOString(),
      profile: buildDefaultProfile(
        accountId,
        dialCode,
        params.defaultCurrency,
        digits
      ),
      alerts: buildDefaultAlerts(),
      security: buildDefaultSecurity(),
    };
    accounts[accountId] = record;
    writeLocalAccounts(accounts);
  }

  const token = await createLocalToken(accountId);
  return {
    ok: true,
    email: record.email,
    phone: record.phone || e164,
    token,
    profile: record.profile,
    alerts: record.alerts,
    security: record.security,
  };
}

function findAccountKeyForSession(
  accounts: Record<string, LocalAccountRecord>,
  session: { email: string; phone?: string }
): string | null {
  const emailKey = sanitizePlainText(session.email, 254).toLowerCase();
  if (accounts[emailKey]) return emailKey;
  if (session.phone) {
    const phoneKey = `phone:${sanitizePlainText(session.phone, 32)}`;
    if (accounts[phoneKey]) return phoneKey;
  }
  if (emailKey.startsWith('+')) {
    const phoneKey = `phone:${emailKey}`;
    if (accounts[phoneKey]) return phoneKey;
  }
  return null;
}

export function localGetAccountState(session: {
  email: string;
  phone?: string;
}): LocalAccountRecord | null {
  const accounts = readLocalAccounts();
  const key = findAccountKeyForSession(accounts, session);
  return key ? accounts[key] : null;
}

export function localUpdateProfile(
  session: { email: string; phone?: string },
  nextProfile: UserProfile
): UserProfile {
  const accounts = readLocalAccounts();
  const key =
    findAccountKeyForSession(accounts, session) ||
    sanitizePlainText(session.email, 254).toLowerCase();
  const existing = accounts[key];
  const sanitizedProfile: UserProfile = {
    fullName: sanitizePlainText(nextProfile.fullName, 100),
    email: sanitizePlainText(nextProfile.email, 254),
    phoneCountryCode: sanitizePlainText(nextProfile.phoneCountryCode, 10) || '+1',
    phoneNumber: sanitizePlainText(nextProfile.phoneNumber, 24),
    deliveryAddress: sanitizePlainText(nextProfile.deliveryAddress, 240),
    defaultCurrency:
      sanitizePlainText(nextProfile.defaultCurrency, 6).toUpperCase() || 'USD',
  };

  if (existing) {
    existing.profile = sanitizedProfile;
    accounts[key] = existing;
    writeLocalAccounts(accounts);
  }
  return sanitizedProfile;
}

export async function localChangePassword(params: {
  session: { email: string; phone?: string };
  currentPasswordHash: string;
  newPasswordHash: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!/^[a-f0-9]{64}$/i.test(params.newPasswordHash)) {
    return { ok: false, error: 'Invalid new password payload.' };
  }

  const accounts = readLocalAccounts();
  const key = findAccountKeyForSession(accounts, params.session);
  if (!key) {
    return { ok: false, error: 'Account not found in browser storage.' };
  }
  const record = accounts[key];

  if (record.passwordVerifier) {
    if (!/^[a-f0-9]{64}$/i.test(params.currentPasswordHash)) {
      return { ok: false, error: 'Please enter your current password.' };
    }
    const checkVerifier = await sha256Hex(
      `${record.salt}:${params.currentPasswordHash.toLowerCase()}`
    );
    if (!timingSafeHexEquals(checkVerifier, record.passwordVerifier)) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
  }

  const nextSalt = getRandomHex(16);
  record.salt = nextSalt;
  record.passwordVerifier = await sha256Hex(
    `${nextSalt}:${params.newPasswordHash.toLowerCase()}`
  );
  accounts[key] = record;
  writeLocalAccounts(accounts);
  return { ok: true };
}

export function localSyncAccountData(
  session: { email: string; phone?: string },
  patch: Partial<
    Pick<
      LocalAccountRecord,
      'alerts' | 'security' | 'favorites' | 'cart' | 'orders'
    >
  >
): void {
  const accounts = readLocalAccounts();
  const key = findAccountKeyForSession(accounts, session);
  if (!key) return;
  accounts[key] = {
    ...accounts[key],
    ...patch,
  };
  writeLocalAccounts(accounts);
}
