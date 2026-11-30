import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  DIAL_COUNTRY_OPTIONS,
  getDialCodeForCountry,
  normalizeLocalPhoneDigits,
  validateInternationalPhone,
} from '../data/dialCodes';
import type {
  AlertPreferences,
  SecurityPreferences,
  UserProfile,
} from '../types';
import {
  ClientRateLimiter,
  sha256HashPassword,
  validateEmail,
  validatePasswordStrength,
} from '../utils/security';
import {
  localLoginEmail,
  localSendPhoneOtp,
  localSignupEmail,
  localVerifyPhoneOtp,
  tryFetchJson,
} from '../utils/localAuthFallback';
import { PriceHubBrand } from './Logo';

export interface AuthSession {
  email: string;
  token: string;
  phone?: string;
  profile?: UserProfile;
  alerts?: AlertPreferences;
  security?: SecurityPreferences;
}

interface AuthGateProps {
  detectedCountryCode: string;
  defaultCurrency: string;
  isDark: boolean;
  onToggleDark: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  detectedCountryCode,
  defaultCurrency,
  isDark,
  onToggleDark,
  onAuthenticated,
}) => {
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [emailMode, setEmailMode] = useState<'login' | 'signup'>('login');

  // Email & Password state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Phone & OTP state
  const [selectedDialCountry, setSelectedDialCountry] = useState(
    detectedCountryCode || 'US'
  );
  const [dialDropdownOpen, setDialDropdownOpen] = useState(false);
  const [dialSearch, setDialSearch] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpToast, setDemoOtpToast] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const authRateLimiterRef = useRef(new ClientRateLimiter(8, 60_000));

  useEffect(() => {
    if (detectedCountryCode) {
      setSelectedDialCountry((prev) =>
        prev === 'US' && detectedCountryCode !== 'US'
          ? detectedCountryCode
          : prev
      );
    }
  }, [detectedCountryCode]);

  useEffect(() => {
    if (!dialDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDialDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dialDropdownOpen]);

  const activeDialOption = useMemo(
    () =>
      DIAL_COUNTRY_OPTIONS.find((c) => c.code === selectedDialCountry) ??
      DIAL_COUNTRY_OPTIONS[0],
    [selectedDialCountry]
  );

  const filteredDialCountries = useMemo(() => {
    const q = dialSearch.trim().toLowerCase();
    if (!q) return DIAL_COUNTRY_OPTIONS;
    return DIAL_COUNTRY_OPTIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [dialSearch]);

  const passwordStrength = useMemo(
    () => validatePasswordStrength(password),
    [password]
  );

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!validateEmail(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (emailMode === 'signup' && !passwordStrength.isStrong) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }

    if (emailMode === 'login' && password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    const rateCheck = authRateLimiterRef.current.checkAndRecord();
    if (!rateCheck.allowed) {
      setError(
        `Too many authentication attempts. Please wait ${rateCheck.retryAfterSec}s before trying again.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const passwordHash = await sha256HashPassword(cleanEmail, password);
      const endpoint =
        emailMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';

      const pendingRef = (() => {
        try {
          return window.localStorage.getItem('pricehub_pending_referral_v1') || '';
        } catch {
          return '';
        }
      })();

      type EmailAuthPayload = {
        error?: string;
        email?: string;
        token?: string;
        profile?: UserProfile;
        alerts?: AlertPreferences;
        security?: SecurityPreferences;
      };

      const dialCode = getDialCodeForCountry(detectedCountryCode);
      const result = await tryFetchJson<EmailAuthPayload>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          passwordHash,
          dialCode,
          defaultCurrency,
          ...(emailMode === 'signup' && pendingRef ? { referralCode: pendingRef } : {}),
        }),
      });

      let payload: EmailAuthPayload;
      if (result.status === 'unavailable') {
        const localRes =
          emailMode === 'signup'
            ? await localSignupEmail({
                email: cleanEmail,
                passwordHash,
                dialCode,
                defaultCurrency,
              })
            : await localLoginEmail({
                email: cleanEmail,
                passwordHash,
              });
        if (!localRes.ok || !localRes.token || !localRes.email) {
          throw new Error(localRes.error || 'Authentication failed.');
        }
        payload = localRes;
      } else {
        if (!result.ok || !result.data.token || !result.data.email) {
          throw new Error(result.data?.error || 'Authentication failed.');
        }
        payload = result.data;
      }

      try {
        window.localStorage.removeItem('pricehub_pending_referral_v1');
      } catch {
        // Ignore storage error
      }
      authRateLimiterRef.current.reset();
      onAuthenticated({
        email: payload.email!,
        token: payload.token!,
        profile: payload.profile,
        alerts: payload.alerts,
        security: payload.security,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateInternationalPhone(
      activeDialOption.dialCode,
      phoneNumber
    );
    if (!check.valid) {
      setError(check.error || 'Please enter a valid mobile number.');
      return;
    }

    const rateCheck = authRateLimiterRef.current.checkAndRecord();
    if (!rateCheck.allowed) {
      setError(
        `Please wait ${rateCheck.retryAfterSec}s before requesting another code.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      type SendOtpPayload = {
        ok?: boolean;
        error?: string;
        demoOtp?: string;
      };
      const cleanDigits = normalizeLocalPhoneDigits(phoneNumber);
      const result = await tryFetchJson<SendOtpPayload>(
        '/api/auth/phone/send-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneCountryCode: activeDialOption.dialCode,
            phoneNumber: cleanDigits,
          }),
        }
      );

      let payload: SendOtpPayload;
      if (result.status === 'unavailable') {
        const localRes = localSendPhoneOtp({
          phoneCountryCode: activeDialOption.dialCode,
          phoneNumber: cleanDigits,
        });
        if (!localRes.ok) {
          throw new Error(localRes.error || 'Could not send OTP.');
        }
        payload = localRes;
      } else {
        if (!result.ok || !result.data.ok) {
          throw new Error(result.data?.error || 'Could not send OTP.');
        }
        payload = result.data;
      }

      setOtpSent(true);
      setOtpCode('');
      if (payload.demoOtp) {
        setDemoOtpToast(payload.demoOtp);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to send verification code.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanOtp = otpCode.replace(/[^\d]/g, '');
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setIsSubmitting(true);
    try {
      const pendingRef = (() => {
        try {
          return window.localStorage.getItem('pricehub_pending_referral_v1') || '';
        } catch {
          return '';
        }
      })();

      type VerifyOtpPayload = {
        error?: string;
        email?: string;
        phone?: string;
        token?: string;
        profile?: UserProfile;
        alerts?: AlertPreferences;
        security?: SecurityPreferences;
      };
      const cleanDigits = normalizeLocalPhoneDigits(phoneNumber);
      const result = await tryFetchJson<VerifyOtpPayload>(
        '/api/auth/phone/verify-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phoneCountryCode: activeDialOption.dialCode,
            phoneNumber: cleanDigits,
            otp: cleanOtp,
            defaultCurrency,
            ...(pendingRef ? { referralCode: pendingRef } : {}),
          }),
        }
      );

      let payload: VerifyOtpPayload;
      if (result.status === 'unavailable') {
        const localRes = await localVerifyPhoneOtp({
          phoneCountryCode: activeDialOption.dialCode,
          phoneNumber: cleanDigits,
          otp: cleanOtp,
          defaultCurrency,
        });
        if (!localRes.ok || !localRes.token) {
          throw new Error(localRes.error || 'Verification failed.');
        }
        payload = localRes;
      } else {
        if (!result.ok || !result.data.token) {
          throw new Error(result.data?.error || 'Verification failed.');
        }
        payload = result.data;
      }

      try {
        window.localStorage.removeItem('pricehub_pending_referral_v1');
      } catch {
        // Ignore storage error
      }
      authRateLimiterRef.current.reset();
      onAuthenticated({
        email: payload.email || payload.phone || 'Verified Member',
        phone: payload.phone,
        token: payload.token!,
        profile: payload.profile,
        alerts: payload.alerts,
        security: payload.security,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Invalid verification code.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-neutral-100/80 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
        <PriceHubBrand logoClassName="w-9 h-9" textClassName="text-lg" />

        <button
          type="button"
          onClick={onToggleDark}
          aria-label="Toggle theme"
          className="w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-zinc-700" />
          )}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg p-6 sm:p-8">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-xs font-semibold mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Global Persistent Account · Stay Signed In</span>
          </div>

          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Welcome to PriceHub Global
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Sign in once with your mobile number or email to compare live prices worldwide.
          </p>

          {/* Primary Login Method Tabs: Phone Number vs Email */}
          <div className="mt-5 grid grid-cols-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setAuthMethod('phone');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                authMethod === 'phone'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Phone Number</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMethod('email');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                authMethod === 'email'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {authMethod === 'phone' ? (
            <form
              onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}
              className="mt-5 space-y-4"
              noValidate
            >
              {/* Searchable Global Country Dial Code + Phone Input */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  International Phone Number
                </label>
                <div className="flex gap-2 relative" ref={dropdownRef}>
                  <button
                    type="button"
                    disabled={otpSent}
                    onClick={() => setDialDropdownOpen((o) => !o)}
                    aria-label="Select country dial code"
                    className="h-10 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <span className="text-base leading-none">
                      {activeDialOption.flag}
                    </span>
                    <span className="font-mono text-xs font-bold">
                      {activeDialOption.dialCode}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                  </button>

                  {dialDropdownOpen && (
                    <div className="absolute start-0 top-11 z-50 w-72 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
                      <div className="p-2 border-b border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
                        <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <input
                          type="text"
                          value={dialSearch}
                          onChange={(e) => setDialSearch(e.target.value)}
                          placeholder="Search country or +code..."
                          autoFocus
                          className="w-full text-xs bg-transparent text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                        />
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/60">
                        {filteredDialCountries.map((country) => (
                          <button
                            key={country.code}
                            type="button"
                            onClick={() => {
                              setSelectedDialCountry(country.code);
                              setDialDropdownOpen(false);
                              setDialSearch('');
                            }}
                            className={`w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer ${
                              country.code === selectedDialCountry
                                ? 'bg-red-50 dark:bg-red-950/40 font-semibold text-red-700 dark:text-red-300'
                                : 'text-zinc-700 dark:text-zinc-200'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span>{country.flag}</span>
                              <span className="truncate">{country.name}</span>
                            </span>
                            <span className="font-mono font-semibold text-zinc-500 dark:text-zinc-400 shrink-0 ms-2">
                              {country.dialCode}
                            </span>
                          </button>
                        ))}
                        {filteredDialCountries.length === 0 && (
                          <p className="px-3 py-4 text-xs text-zinc-400 text-center">
                            No matching country code
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  <input
                    type="tel"
                    inputMode="tel"
                    required
                    disabled={otpSent}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="300 1234567"
                    className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-500/20 disabled:opacity-60"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  195+ global country codes supported. Auto-detected{' '}
                  {activeDialOption.dialCode}.
                </p>
              </div>

              {/* Instant Verification Code Banner + 6-Digit OTP Input */}
              {otpSent && (
                <div className="space-y-3">
                  {demoOtpToast && (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                        <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Your verification code:{' '}
                          <strong className="font-mono text-sm tracking-wider">
                            {demoOtpToast}
                          </strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtpCode(demoOtpToast)}
                        className="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-zinc-950 text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        Auto-fill
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-otp"
                        className="text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                      >
                        Enter 6-Digit OTP Code
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                          setDemoOtpToast(null);
                          setError(null);
                        }}
                        className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Change Number
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) =>
                          setOtpCode(e.target.value.replace(/[^\d]/g, ''))
                        }
                        placeholder="••••••"
                        className="w-full h-10 ps-9 pe-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-base tracking-[0.35em] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-500/20"
                      />
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-10 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting
                  ? 'Verifying...'
                  : otpSent
                    ? 'Verify & Sign In'
                    : 'Send Verification Code (OTP)'}
              </button>
            </form>
          ) : (
            <div className="mt-5 space-y-4">
              {/* Email Sub-Tabs: Sign In vs Create Account */}
              <div className="grid grid-cols-2 p-1 rounded-lg bg-stone-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('login');
                    setError(null);
                  }}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    emailMode === 'login'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode('signup');
                    setError(null);
                  }}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    emailMode === 'signup'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form
                onSubmit={handleEmailSubmit}
                className="space-y-4"
                noValidate
              >
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-10 ps-9 pe-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        emailMode === 'login'
                          ? 'current-password'
                          : 'new-password'
                      }
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        emailMode === 'login'
                          ? 'Enter your password'
                          : 'Create a strong password'
                      }
                      className="w-full h-10 ps-9 pe-10 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {emailMode === 'signup' && (
                  <div className="rounded-lg bg-stone-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-3 grid grid-cols-2 gap-1.5 text-[11px]">
                    {[
                      { ok: passwordStrength.minLength, label: '8+ characters' },
                      {
                        ok: passwordStrength.hasUpper,
                        label: 'Uppercase letter',
                      },
                      {
                        ok: passwordStrength.hasLower,
                        label: 'Lowercase letter',
                      },
                      { ok: passwordStrength.hasNumber, label: 'Number (0-9)' },
                      {
                        ok: passwordStrength.hasSpecial,
                        label: 'Special symbol',
                      },
                    ].map((rule) => (
                      <div
                        key={rule.label}
                        className={`flex items-center gap-1.5 ${
                          rule.ok
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-zinc-400 dark:text-zinc-500'
                        }`}
                      >
                        <Check
                          className={`w-3 h-3 shrink-0 ${
                            rule.ok ? 'opacity-100' : 'opacity-30'
                          }`}
                        />
                        <span>{rule.label}</span>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-10 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? 'Securing session...'
                    : emailMode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
