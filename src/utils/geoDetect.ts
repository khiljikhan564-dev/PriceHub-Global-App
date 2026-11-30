import { COUNTRIES } from '../data/countries';
import type { LanguageCode } from '../types';

const VALID_COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Asia/Karachi': 'PK',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US',
  'Asia/Dubai': 'AE',
  'Asia/Riyadh': 'SA',
  'Europe/London': 'GB',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Europe/Berlin': 'DE',
  'Europe/Paris': 'FR',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Warsaw': 'PL',
  'Europe/Istanbul': 'TR',
  'Asia/Istanbul': 'TR',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Australia/Sydney': 'AU',
  'Australia/Melbourne': 'AU',
  'Asia/Tokyo': 'JP',
  'Asia/Shanghai': 'CN',
  'Asia/Seoul': 'KR',
  'Asia/Singapore': 'SG',
  'Asia/Bangkok': 'TH',
  'Asia/Jakarta': 'ID',
  'Asia/Manila': 'PH',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Dhaka': 'BD',
  'Asia/Colombo': 'LK',
  'Asia/Kathmandu': 'NP',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM',
  'Africa/Cairo': 'EG',
  'Africa/Johannesburg': 'ZA',
  'Africa/Lagos': 'NG',
  'Africa/Nairobi': 'KE',
  'Africa/Casablanca': 'MA',
  'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Bogota': 'CO',
  'America/Santiago': 'CL',
  'America/Lima': 'PE',
  'Pacific/Auckland': 'NZ',
  'Europe/Zurich': 'CH',
  'Europe/Vienna': 'AT',
  'Europe/Brussels': 'BE',
  'Europe/Lisbon': 'PT',
  'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO',
  'Europe/Copenhagen': 'DK',
  'Europe/Dublin': 'IE',
  'Asia/Taipei': 'TW',
  'Asia/Ho_Chi_Minh': 'VN',
};

const COUNTRY_DEFAULT_LANGUAGE: Record<string, LanguageCode> = {
  PK: 'ur',
  SA: 'ar',
  AE: 'ar',
  EG: 'ar',
  QA: 'ar',
  KW: 'ar',
  BH: 'ar',
  OM: 'ar',
  JO: 'ar',
  IQ: 'ar',
  LB: 'ar',
  MA: 'ar',
  DZ: 'ar',
  TN: 'ar',
  YE: 'ar',
  SY: 'ar',
  PS: 'ar',
  LY: 'ar',
  SD: 'ar',
  IN: 'hi',
  ES: 'es',
  MX: 'es',
  AR: 'es',
  CO: 'es',
  CL: 'es',
  PE: 'es',
  VE: 'es',
  EC: 'es',
  GT: 'es',
  CU: 'es',
  BO: 'es',
  DO: 'es',
  HN: 'es',
  PY: 'es',
  SV: 'es',
  NI: 'es',
  CR: 'es',
  PA: 'es',
  UY: 'es',
  FR: 'fr',
  MC: 'fr',
  SN: 'fr',
  CI: 'fr',
  CM: 'fr',
  DE: 'de',
  AT: 'de',
  LI: 'de',
  CN: 'zh',
  TW: 'zh',
  TR: 'tr',
  BR: 'pt',
  PT: 'pt',
  AO: 'pt',
  MZ: 'pt',
};

const SUPPORTED_LANGS = new Set<LanguageCode>([
  'en',
  'ur',
  'ar',
  'hi',
  'es',
  'fr',
  'de',
  'zh',
  'tr',
  'pt',
]);

export function languageForCountry(countryCode: string): LanguageCode {
  return COUNTRY_DEFAULT_LANGUAGE[countryCode] ?? 'en';
}

export function getTwoLanguagesForCountry(countryCode: string): [LanguageCode, LanguageCode] {
  const local = COUNTRY_DEFAULT_LANGUAGE[countryCode.toUpperCase()];
  if (local && local !== 'en') {
    return ['en', local];
  }
  if (countryCode.toUpperCase() === 'CA' || countryCode.toUpperCase() === 'GB') {
    return ['en', 'fr'];
  }
  return ['en', 'es'];
}

export { getDialCodeForCountry } from '../data/dialCodes';

export function detectBrowserLocation(): {
  countryCode: string;
  language: LanguageCode;
} {
  let detectedCountry = 'US';

  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    if (TIMEZONE_TO_COUNTRY[tz]) {
      detectedCountry = TIMEZONE_TO_COUNTRY[tz];
    }

    const locales = [
      ...(navigator.languages ?? []),
      navigator.language,
    ].filter(Boolean);

    for (const loc of locales) {
      const parts = loc.split(/[-_]/);
      const region = parts[1]?.toUpperCase();

      if (region && VALID_COUNTRY_CODES.has(region) && detectedCountry === 'US') {
        detectedCountry = region;
      }
    }
  } catch {
    // Fallback gracefully
  }

  return {
    countryCode: detectedCountry,
    language: 'en',
  };
}
