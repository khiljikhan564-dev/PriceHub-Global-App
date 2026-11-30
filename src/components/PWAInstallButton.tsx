import React, { useState } from 'react';
import {
  Download,
  Laptop,
  Monitor,
  Share,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PriceHubLogo } from './Logo';

interface PWAInstallButtonProps {
  label: string;
  fullWidth?: boolean;
  variant?: 'primary' | 'subtle';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  label,
  fullWidth = false,
  variant = 'primary',
}) => {
  const { isInstallable, isInstalled, isIOS, platform, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          fullWidth
            ? 'w-full px-4 py-3 rounded-xl bg-[#DC4B57] hover:bg-[#C93B47] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400'
            : variant === 'subtle'
              ? 'h-9 sm:h-10 px-3 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400'
              : 'h-9 sm:h-10 px-3 rounded-lg bg-[#DC4B57] hover:bg-[#C93B47] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400'
        }
      >
        <Download
          className={`w-3.5 h-3.5 shrink-0 ${
            fullWidth || variant === 'primary'
              ? 'text-white'
              : 'text-[#DC4B57] dark:text-rose-400'
          }`}
        />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <PriceHubLogo className="w-10 h-10 shrink-0" />
                <div>
                  <h3
                    id="pwa-install-title"
                    className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50"
                  >
                    Install PriceHub Global
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Works on Mobile, Tablet, Laptop &amp; Desktop PC
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
              {isIOS || platform === 'ios' ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 space-y-2">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <Share className="w-4 h-4 text-[#DC4B57] dark:text-rose-400" />
                    iPhone &amp; iPad (Safari)
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    <li>
                      Tap the <strong>Share</strong> icon in Safari.
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong> in the top-right corner.
                    </li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 space-y-1.5">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-[#DC4B57] dark:text-rose-400" />
                      Android Phones &amp; Tablets
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Open browser menu (<strong>⋮</strong>) in Chrome or Edge and tap{' '}
                      <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 space-y-1.5">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      {platform === 'mac' ? (
                        <Laptop className="w-3.5 h-3.5 text-[#DC4B57] dark:text-rose-400" />
                      ) : (
                        <Monitor className="w-3.5 h-3.5 text-[#DC4B57] dark:text-rose-400" />
                      )}
                      Windows PC, MacBook &amp; Desktop
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Click the <strong>Install</strong> icon in the Chrome/Edge address bar (or Safari{' '}
                      <strong>File → Add to Dock</strong> on macOS) to launch PriceHub Global as a standalone desktop app.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 space-y-1.5">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <Tablet className="w-3.5 h-3.5 text-[#DC4B57] dark:text-rose-400" />
                      iPhone &amp; iPad (Safari)
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Tap <strong>Share</strong> in Safari, then choose{' '}
                      <strong>Add to Home Screen</strong>.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
