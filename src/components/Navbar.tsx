import React, { useEffect, useRef, useState } from 'react';
import { Globe, Mic, MicOff, Moon, Search, Sun, X } from 'lucide-react';
import { LANGUAGES, type TranslationStrings } from '../data/translations';
import type { LanguageCode } from '../types';
import { getTwoLanguagesForCountry } from '../utils/geoDetect';
import { sanitizeSearchQuery } from '../utils/security';
import { PriceHubBrand } from './Logo';
import { PWAInstallButton } from './PWAInstallButton';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface NavbarProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onVoiceSearch: (transcript: string) => void;
  onClearSearch: () => void;
  countryCode: string;
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  isDark: boolean;
  onToggleDark: () => void;
  onAppInstalled?: () => void;
  t: TranslationStrings;
}

const SPEECH_LOCALE_BY_LANG: Record<LanguageCode, string> = {
  en: 'en-US',
  ur: 'ur-PK',
  ar: 'ar-SA',
  hi: 'hi-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  zh: 'zh-CN',
  tr: 'tr-TR',
  pt: 'pt-BR',
};

export const Navbar: React.FC<NavbarProps> = ({
  query,
  onQueryChange,
  onSearchSubmit,
  onVoiceSearch,
  onClearSearch,
  countryCode,
  language,
  onSelectLanguage,
  isDark,
  onToggleDark,
  onAppInstalled,
  t,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isRequestingMic, setIsRequestingMic] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<LanguageCode>(() =>
    language === 'ur' || language === 'hi' ? language : 'en'
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef<string>('');

  const [, localLangCode] = getTwoLanguagesForCountry(countryCode);
  const localLangMeta =
    LANGUAGES.find((l) => l.code === localLangCode) ?? LANGUAGES[1];
  const isNativeActive = language !== 'en';

  const voiceLanguageOptions = React.useMemo(() => {
    const base: Array<{ code: LanguageCode; label: string }> = [
      { code: 'en', label: 'English' },
      { code: 'ur', label: 'اردو (Urdu)' },
      { code: 'hi', label: 'हिन्दी (Hindi)' },
    ];
    if (
      localLangMeta &&
      !base.some((item) => item.code === localLangMeta.code)
    ) {
      base.push({ code: localLangMeta.code, label: localLangMeta.nativeName });
    }
    return base;
  }, [localLangMeta]);

  useEffect(() => {
    setVoiceLang(language);
  }, [language]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup abort errors
        }
      }
    };
  }, []);

  const stopVoiceSearch = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setIsListening(false);
    setIsRequestingMic(false);
  };

  const requestMicrophonePermission = async (): Promise<boolean> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return true;
    }
    try {
      setIsRequestingMic(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return true;
    } catch {
      return false;
    } finally {
      setIsRequestingMic(false);
    }
  };

  const startVoiceSearch = async (overrideLang?: LanguageCode) => {
    const activeSpeechLang = overrideLang ?? voiceLang;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }

    setVoiceError(null);
    setVoiceTranscript('');
    latestTranscriptRef.current = '';

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setIsListening(true);
      setVoiceError(
        'Voice search requires Web Speech API support (available in Chrome, Edge, Android WebView, or Safari).'
      );
      return;
    }

    setIsListening(true);

    const hasMicPermission = await requestMicrophonePermission();
    if (!hasMicPermission) {
      setVoiceError(
        'Microphone permission was denied. Please allow microphone access in your browser settings and tap the mic icon again.'
      );
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognitionRef.current = recognition;
      recognition.lang = SPEECH_LOCALE_BY_LANG[activeSpeechLang] || 'en-US';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let finalCaptured = '';

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalCaptured = `${finalCaptured} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        const liveText = sanitizeSearchQuery(finalCaptured || interim);
        latestTranscriptRef.current = liveText;
        setVoiceTranscript(liveText);

        if (finalCaptured) {
          const safeFinal = sanitizeSearchQuery(finalCaptured);
          latestTranscriptRef.current = safeFinal;
          setIsListening(false);
          if (safeFinal) {
            onVoiceSearch(safeFinal);
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError(
            'Microphone permission denied. Please allow mic access and try again.'
          );
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Tap the microphone and speak clearly.');
        } else if (event.error !== 'aborted') {
          setVoiceError('Unable to recognize voice right now. Please try again.');
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        const safePending = sanitizeSearchQuery(latestTranscriptRef.current);
        if (!finalCaptured && safePending) {
          setIsListening(false);
          onVoiceSearch(safePending);
        }
      };

      recognition.start();
    } catch {
      setVoiceError('Unable to start voice recognition.');
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#232F3E] bg-[#131921] text-white shadow-sm">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5">
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
            {/* Left: Amazon-Styled PriceHub Global Logo */}
            <button
              type="button"
              onClick={onClearSearch}
              className="flex items-center text-start whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] rounded-lg py-0.5 cursor-pointer"
            >
              <PriceHubBrand
                logoClassName="w-8 h-8 sm:w-9 sm:h-9 transition-transform duration-150 group-hover:scale-105"
                textClassName="text-base sm:text-lg"
                onDarkHeader
              />
            </button>

            {/* Right controls: Two-Step Language Toggle + Install + Theme */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 lg:order-3">
              <button
                type="button"
                onClick={() =>
                  onSelectLanguage(isNativeActive ? 'en' : localLangMeta.code)
                }
                aria-label={
                  isNativeActive
                    ? 'Switch to English'
                    : `Switch to ${localLangMeta.nativeName}`
                }
                className={`min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] ${
                  isNativeActive
                    ? 'btn-amazon-yellow'
                    : 'border border-white/25 bg-[#232F3E] hover:bg-[#2F3E52] text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                {isNativeActive ? (
                  <span>English</span>
                ) : (
                  <span>
                    <span className="hidden sm:inline">Switch to </span>
                    {localLangMeta.nativeName}
                  </span>
                )}
              </button>

              <PWAInstallButton
                label={t.installAppShort}
                variant="subtle"
                onInstalled={onAppInstalled}
              />

              <button
                type="button"
                onClick={onToggleDark}
                aria-label={isDark ? t.themeToggleLight : t.themeToggleDark}
                title={isDark ? t.themeToggleLight : t.themeToggleDark}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/25 bg-[#232F3E] hover:bg-[#2F3E52] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#FFD814]" />
                ) : (
                  <Moon className="w-4 h-4 text-white" />
                )}
              </button>
            </div>

            {/* Center: Wide Amazon-Style Clean Search Bar with Organized Voice, Clear & Search Icons */}
            <form
              onSubmit={onSearchSubmit}
              className="w-full lg:flex-1 lg:max-w-3xl xl:max-w-4xl lg:order-2 flex items-center gap-1.5 sm:gap-2 rounded-lg border border-transparent bg-white ps-3 sm:ps-3.5 pe-1 py-1 shadow-xs focus-within:ring-2 focus-within:ring-[#FF9900] transition-shadow"
            >
              <Search
                className="w-4 h-4 text-zinc-500 shrink-0 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                maxLength={120}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="flex-1 min-w-0 h-9 sm:h-10 px-2 sm:px-2.5 bg-transparent text-sm sm:text-[15px] text-[#0F1111] placeholder:text-zinc-500 focus:outline-none"
              />
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label="Clear search query"
                    title="Clear"
                    className="w-9 h-9 rounded-md flex items-center justify-center text-zinc-500 hover:text-[#0F1111] hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <span
                  className="hidden sm:block w-px h-5 bg-zinc-200 shrink-0"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => {
                    void startVoiceSearch();
                  }}
                  aria-label="Voice Search (English, Urdu, Hindi)"
                  aria-pressed={isListening}
                  title="Voice Search (English / اردو / हिन्दी)"
                  className={`h-9 px-2.5 rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                    isListening
                      ? 'bg-[#FF9900] text-[#0F1111] font-bold animate-pulse'
                      : 'text-[#131921] hover:text-[#0F1111] hover:bg-[#FFF8EB] border border-zinc-200/80'
                  }`}
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  {isListening && (
                    <span className="hidden sm:inline text-[11px] font-bold">
                      Listening
                    </span>
                  )}
                </button>
                <button
                  type="submit"
                  className="h-9 sm:h-10 px-4 sm:px-5 rounded-md btn-amazon-orange text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
                >
                  {t.searchButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      </header>

      {/* Voice Search Listening Modal (Supports English, Urdu, Hindi & Local Language) */}
      {isListening && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Voice Search"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl text-center space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold">
                {voiceLanguageOptions.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      setVoiceLang(opt.code);
                      void startVoiceSearch(opt.code);
                    }}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      voiceLang === opt.code
                        ? 'bg-[#131921] text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-[#0F1111]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={stopVoiceSearch}
                aria-label="Close voice search"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!voiceError ? (
              <>
                <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                  <span className="absolute inset-0 rounded-full bg-[#FF9900]/35 animate-ping" />
                  <span className="relative w-16 h-16 rounded-full btn-amazon-orange flex items-center justify-center shadow-lg">
                    <Mic className="w-7 h-7 text-[#0F1111]" />
                  </span>
                </div>

                {/* Animated listening equalizer bars */}
                <div className="flex items-center justify-center gap-1 h-6" aria-hidden="true">
                  <span className="w-1 h-3 rounded-full bg-[#FFD814] animate-pulse" />
                  <span className="w-1 h-6 rounded-full bg-[#FF9900] animate-pulse [animation-delay:120ms]" />
                  <span className="w-1 h-4 rounded-full bg-[#FFD814] animate-pulse [animation-delay:240ms]" />
                  <span className="w-1 h-6 rounded-full bg-[#FF9900] animate-pulse [animation-delay:360ms]" />
                  <span className="w-1 h-3 rounded-full bg-[#FFD814] animate-pulse [animation-delay:480ms]" />
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-[#0F1111] dark:text-zinc-50">
                    {isRequestingMic
                      ? 'Allow Microphone Access...'
                      : `Listening (${
                          voiceLanguageOptions.find((o) => o.code === voiceLang)
                            ?.label ?? 'English'
                        })...`}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 min-h-[2rem]">
                    {voiceTranscript ||
                      'Speak a product name in English, Urdu, or Hindi (e.g. "iPhone 15", "earbuds", "جوتے")'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const spoken = latestTranscriptRef.current.trim() || voiceTranscript.trim();
                    stopVoiceSearch();
                    if (spoken) {
                      onVoiceSearch(spoken);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl btn-amazon-orange text-xs font-bold cursor-pointer"
                >
                  {voiceTranscript.trim() ? 'Search Now' : 'Cancel'}
                </button>
              </>
            ) : (
              <>
                <div className="w-14 h-14 rounded-full badge-amazon-amber flex items-center justify-center mx-auto">
                  <MicOff className="w-6 h-6 text-[#0F1111]" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F1111] dark:text-zinc-50">
                    Voice Search Unavailable
                  </h3>
                  <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                    {voiceError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={stopVoiceSearch}
                  className="w-full py-2.5 rounded-xl btn-amazon-yellow text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
