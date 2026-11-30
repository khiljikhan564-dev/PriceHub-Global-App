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
  t,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<LanguageCode>(language);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [, localLangCode] = getTwoLanguagesForCountry(countryCode);
  const localLangMeta =
    LANGUAGES.find((l) => l.code === localLangCode) ?? LANGUAGES[1];
  const isNativeActive = language !== 'en';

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
  };

  const startVoiceSearch = (overrideLang?: LanguageCode) => {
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

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setIsListening(true);
      setVoiceError(
        'Voice search is not supported in this browser. Try Chrome, Edge, or Safari.'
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

      setIsListening(true);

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
        setVoiceTranscript(liveText);

        if (finalCaptured) {
          const safeFinal = sanitizeSearchQuery(finalCaptured);
          setIsListening(false);
          if (safeFinal) {
            onVoiceSearch(safeFinal);
          }
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Microphone permission denied. Please allow mic access and try again.');
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Tap the microphone and speak clearly.');
        } else if (event.error !== 'aborted') {
          setVoiceError('Unable to recognize voice right now. Please try again.');
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        const safePending = sanitizeSearchQuery(voiceTranscript);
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
      <header className="sticky top-0 z-40 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5">
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
            {/* Left: Crimson Red PriceHub Global Logo */}
            <button
              type="button"
              onClick={onClearSearch}
              className="flex items-center text-start whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 rounded-lg py-0.5 cursor-pointer"
            >
              <PriceHubBrand
                logoClassName="w-8 h-8 sm:w-9 sm:h-9 transition-transform duration-150 group-hover:scale-105"
                textClassName="text-base sm:text-lg"
              />
            </button>

            {/* Right controls: Two-Step Language Toggle Pill + Install + Theme */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 lg:order-3">
              {/* Prominent Two-Step Language Toggle Pill (English <-> Native National Language) */}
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
                className={`min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                  isNativeActive
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100'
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

              <PWAInstallButton label={t.installAppShort} variant="subtle" />

              <button
                type="button"
                onClick={onToggleDark}
                aria-label={isDark ? t.themeToggleLight : t.themeToggleDark}
                title={isDark ? t.themeToggleLight : t.themeToggleDark}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-zinc-700" />
                )}
              </button>
            </div>

            {/* Center: Wide, Spacious White/Neutral Search Bar with Non-Overlapping Action Icons */}
            <form
              onSubmit={onSearchSubmit}
              className="w-full lg:flex-1 lg:max-w-3xl xl:max-w-4xl lg:order-2 flex items-center gap-1.5 sm:gap-2 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 ps-3.5 sm:ps-4 pe-1.5 py-1 shadow-xs focus-within:border-zinc-400 dark:focus-within:border-zinc-500 focus-within:ring-2 focus-within:ring-zinc-900/10 dark:focus-within:ring-white/10 transition-shadow"
            >
              <Search
                className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                maxLength={120}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="flex-1 min-w-0 h-9 sm:h-10 px-2 sm:px-3 bg-transparent text-sm sm:text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onQueryChange('')}
                    aria-label="Clear search query"
                    title="Clear"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <span
                  className="hidden sm:block w-px h-5 bg-zinc-200 dark:bg-zinc-700 shrink-0"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => startVoiceSearch()}
                  aria-label="Voice Search"
                  title="Voice Search"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  className="h-9 sm:h-10 px-4 sm:px-5 rounded-full bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                >
                  {t.searchButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      </header>

      {/* Voice Search Listening Modal (Supports Speaking in English or Local Language) */}
      {isListening && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Voice Search"
        >
          <div className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl text-center space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setVoiceLang('en');
                    startVoiceSearch('en');
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    voiceLang === 'en'
                      ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVoiceLang(localLangMeta.code);
                    startVoiceSearch(localLangMeta.code);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    voiceLang === localLangMeta.code
                      ? 'bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {localLangMeta.nativeName}
                </button>
              </div>

              <button
                type="button"
                onClick={stopVoiceSearch}
                aria-label="Close voice search"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!voiceError ? (
              <>
                <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                  <span className="absolute inset-0 rounded-full bg-rose-400/25 animate-ping" />
                  <span className="relative w-16 h-16 rounded-full bg-[#DC4B57] text-white flex items-center justify-center shadow-lg">
                    <Mic className="w-7 h-7" />
                  </span>
                </div>

                {/* Animated listening equalizer bars */}
                <div className="flex items-center justify-center gap-1 h-6" aria-hidden="true">
                  <span className="w-1 h-3 rounded-full bg-[#DC4B57]/80 animate-pulse" />
                  <span className="w-1 h-6 rounded-full bg-[#DC4B57] animate-pulse [animation-delay:120ms]" />
                  <span className="w-1 h-4 rounded-full bg-[#DC4B57]/80 animate-pulse [animation-delay:240ms]" />
                  <span className="w-1 h-6 rounded-full bg-[#DC4B57] animate-pulse [animation-delay:360ms]" />
                  <span className="w-1 h-3 rounded-full bg-[#DC4B57]/80 animate-pulse [animation-delay:480ms]" />
                </div>

                <div>
                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                    Listening ({voiceLang === 'en' ? 'English' : localLangMeta.nativeName})...
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 min-h-[2rem]">
                    {voiceTranscript || 'Speak a product name like "iPhone 15" or "Nike shoes"'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (voiceTranscript.trim()) {
                      stopVoiceSearch();
                      onVoiceSearch(voiceTranscript.trim());
                    } else {
                      stopVoiceSearch();
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {voiceTranscript.trim() ? 'Search Now' : 'Cancel'}
                </button>
              </>
            ) : (
              <>
                <div className="w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                  <MicOff className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
                    Voice Search Unavailable
                  </h3>
                  <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                    {voiceError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={stopVoiceSearch}
                  className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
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
